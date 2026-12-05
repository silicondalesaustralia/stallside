/**
 * Abandoned inbound STOP/START replay for the sms-recovery cron.
 *
 * Uses the same fail-closed `attributeInboundSms` path as live webhooks.
 * Never guesses a business from customer phone recency.
 * Safe while all sending kill-switches are OFF (no Twilio outbound).
 */

import { prisma } from "@/lib/prisma";
import { attributeInboundSms } from "./attribution";
import type { SmsOptOutType } from "./opt-out";
import {
  clearPlatformSuppression,
  upsertPlatformSuppression,
} from "./suppression";
import { applyAttributedOptOut } from "./webhook-inbound";
import {
  claimSmsWebhookEvent,
  completeSmsWebhookEvent,
  failSmsWebhookEvent,
  parseHeldProviderEventAt,
} from "./webhook-claim";

export type AbandonedWebhookRow = {
  id: string;
  providerMessageSid: string;
  eventKind: string;
  accountSid: string | null;
  toE164: string | null;
  fromE164: string | null;
  optOutType: string | null;
  lastError: string | null;
};

export type OptOutReplayResult =
  | { kind: "replayed"; attribution: string }
  | { kind: "skipped"; reason: string }
  | { kind: "failed"; reason: string };

/**
 * Replay one abandoned inbound STOP/START event with fail-closed attribution.
 */
export async function replayAbandonedOptOutEvent(
  row: AbandonedWebhookRow,
): Promise<OptOutReplayResult> {
  const held = parseHeldProviderEventAt(row.lastError);
  const optOut = (row.optOutType as SmsOptOutType) ?? null;

  if (optOut !== "STOP" && optOut !== "START") {
    return { kind: "skipped", reason: "not_opt_out" };
  }
  if (held === "missing" || held == null) {
    return { kind: "skipped", reason: "provider_event_time_missing" };
  }
  if (!row.fromE164 || !row.toE164) {
    return { kind: "skipped", reason: "missing_e164" };
  }

  const claim = await claimSmsWebhookEvent({
    providerMessageSid: row.providerMessageSid,
    eventKind: row.eventKind,
    accountSid: row.accountSid,
    toE164: row.toE164,
    fromE164: row.fromE164,
    optOutType: optOut,
    providerEventAt: held,
  });
  if (claim.kind !== "claimed") {
    return { kind: "skipped", reason: `claim_${claim.kind}` };
  }

  try {
    const peerE164 = row.fromE164;
    const platformToE164 = row.toE164;

    // Fail-closed attribution using evidence available at the original
    // provider event time — later outbound must not change history.
    const attribution = await attributeInboundSms({
      peerE164,
      platformToE164,
      asOf: held,
    });

    if (attribution.kind === "unattributed") {
      // Ambiguous / no match — never guess tenant. STOP → platform suppress only.
      if (optOut === "STOP") {
        await upsertPlatformSuppression({
          peerE164,
          reason: `cron_replay_unattributed:${attribution.reason ?? "unknown"}`,
          source: "sms_recovery_cron",
          optOutType: "STOP",
          eventAt: held,
        });
      }
      // START while unattributed: do not clear platform suppression (fail closed).
      await completeSmsWebhookEvent(claim.eventId, claim.claimToken);
      return {
        kind: "replayed",
        attribution: `unattributed:${attribution.reason ?? "unknown"}`,
      };
    }

    const ownerId = attribution.ownerId;
    const customerId = attribution.customerId;

    await applyAttributedOptOut({
      ownerId,
      customerId,
      peerE164,
      optOutType: optOut,
      eventAt: held,
    });

    if (optOut === "STOP") {
      await upsertPlatformSuppression({
        peerE164,
        reason: "cron_replay_attributed_stop",
        source: "sms_recovery_cron",
        optOutType: "STOP",
        eventAt: held,
      });
    } else {
      await clearPlatformSuppression(peerE164, prisma, held);
    }

    await completeSmsWebhookEvent(claim.eventId, claim.claimToken);
    return {
      kind: "replayed",
      attribution: attribution.kind,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await failSmsWebhookEvent(claim.eventId, claim.claimToken, message).catch(
      () => {},
    );
    return { kind: "failed", reason: message.slice(0, 200) };
  }
}
