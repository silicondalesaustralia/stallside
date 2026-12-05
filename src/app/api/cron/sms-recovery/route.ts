import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  claimSmsWebhookEvent,
  parseHeldProviderEventAt,
  recoverAbandonedSmsWebhookClaims,
} from "@/lib/sms/webhook-claim";
import { recoverPendingSegmentReconciles } from "@/lib/sms/segment-reconcile";
import { applyAttributedOptOut } from "@/lib/sms/webhook-inbound";
import {
  clearPlatformSuppression,
  upsertPlatformSuppression,
} from "@/lib/sms/suppression";
import type { SmsOptOutType } from "@/lib/sms/opt-out";

export const runtime = "nodejs";

/** Hard bound per invocation — keeps cron cheap and safe. */
const MAX_ABANDONED = 50;
const MAX_SEGMENT = 50;
const MAX_REPLAY = 25;

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

/**
 * Phase 8A recovery cron — abandoned webhook claims (VEN-13) + pending
 * segment reconcile retries (VEN-15). Does NOT enable sending, purchasing,
 * campaigns, or transactional crons.
 *
 * Works even when Twilio stopped retrying: reaped events are re-claimed and
 * STOP/START side-effects replayed when a genuine provider event time was held
 * on the claim row. Ordinary inbound bodies are not reconstructed here — those
 * wait for Twilio retry or a controlled live Message resource fetch (see Phase 8B).
 */
export async function GET(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const claims = await recoverAbandonedSmsWebhookClaims({
    limit: MAX_ABANDONED,
  });

  let replayed = 0;
  let replaySkipped = 0;
  const abandoned = await prisma.smsWebhookEvent.findMany({
    where: {
      processingStatus: "failed",
      lastError: { contains: "abandoned_processing_reaped" },
      eventKind: "inbound",
    },
    orderBy: { updatedAt: "asc" },
    take: MAX_REPLAY,
  });

  for (const row of abandoned) {
    const held = parseHeldProviderEventAt(row.lastError);
    const optOut = (row.optOutType as SmsOptOutType) ?? null;
    if (optOut !== "STOP" && optOut !== "START") {
      replaySkipped += 1;
      continue;
    }
    if (held === "missing" || held == null) {
      replaySkipped += 1;
      continue;
    }
    if (!row.fromE164 || !row.toE164) {
      replaySkipped += 1;
      continue;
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
      replaySkipped += 1;
      continue;
    }

    try {
      const peerE164 = row.fromE164;
      // Best-effort: attribute by phone match for tenant STOP/START replay.
      const customer = await prisma.customer.findFirst({
        where: { phone: peerE164 },
        select: { id: true, ownerId: true },
        orderBy: { updatedAt: "desc" },
      });
      if (customer) {
        await applyAttributedOptOut({
          ownerId: customer.ownerId,
          customerId: customer.id,
          peerE164,
          optOutType: optOut,
          eventAt: held,
        });
        if (optOut === "STOP") {
          await upsertPlatformSuppression({
            peerE164,
            reason: "cron_replay_stop",
            source: "sms_recovery_cron",
            optOutType: "STOP",
            eventAt: held,
          });
        } else {
          await clearPlatformSuppression(peerE164, prisma, held);
        }
      } else if (optOut === "STOP") {
        await upsertPlatformSuppression({
          peerE164,
          reason: "cron_replay_unattributed_stop",
          source: "sms_recovery_cron",
          optOutType: "STOP",
          eventAt: held,
        });
      }

      const { completeSmsWebhookEvent } = await import("@/lib/sms/webhook-claim");
      await completeSmsWebhookEvent(claim.eventId, claim.claimToken);
      replayed += 1;
    } catch (err) {
      const { failSmsWebhookEvent } = await import("@/lib/sms/webhook-claim");
      const message = err instanceof Error ? err.message : String(err);
      await failSmsWebhookEvent(claim.eventId, claim.claimToken, message).catch(
        () => {},
      );
      replaySkipped += 1;
    }
  }

  const segments = await recoverPendingSegmentReconciles({ limit: MAX_SEGMENT });

  return NextResponse.json({
    ok: true,
    abandonedWebhookClaimsReaped: claims.reaped,
    optOutReplayed: replayed,
    optOutReplaySkipped: replaySkipped,
    segmentReconcile: segments,
    bounds: { maxAbandoned: MAX_ABANDONED, maxSegment: MAX_SEGMENT, maxReplay: MAX_REPLAY },
  });
}
