/**
 * Shared platform From — inbound attribution.
 *
 * Never assume 1:1 owner↔From. Collect every eligible live owner candidate,
 * then attribute only when exactly one owner remains (fail closed otherwise).
 *
 * Rules:
 * - Dry-run threads / dry-run outbound never influence live inbound attribution.
 * - Receiving platform number (inbound To) must match outbound From exactly when provided.
 * - Unknown / null sending numbers never false-match.
 * - No arbitrary take/limit that can hide a matching owner.
 * - When `asOf` is set (recovery replay), only outbound evidence with
 *   createdAt <= asOf counts — subsequent messages must not change history.
 *
 * Phase 2 provider notes (not implemented here):
 * - Prefer Twilio Messaging Service Advanced Opt-Out / keyword webhooks over app-level STOP parsing alone.
 * - Suppress delivery to numbers on provider-level block lists / carrier scrap lists.
 * - Deduplicate inbound webhooks by MessageSid before attribution.
 */

import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";

export type InboundAttribution =
  | { kind: "thread"; ownerId: string; threadId: string; customerId: string | null }
  | { kind: "recent_outbound"; ownerId: string; customerId: string | null }
  | { kind: "unattributed"; reason?: string };

const RECENT_OUTBOUND_MS = 14 * 24 * 60 * 60 * 1000;

export type AttributeInboundInput = {
  /** Customer handset E.164 (inbound From). */
  peerE164: string;
  /** Platform receiving number (inbound To). Required for safe shared-pool matching. */
  platformToE164?: string | null;
  /**
   * Attribute using evidence available at this instant (inclusive).
   * Recovery replay must pass the original provider event time so later
   * outbound messages cannot change attribution. Live webhooks omit this
   * (defaults to now).
   */
  asOf?: Date;
};

/**
 * Live attribution evidence only:
 * - Dry-run never counts.
 * - QUEUED without Twilio acceptance (no MessageSid) never counts.
 * - Definitive reject (FAILED without SID) never counts.
 * Requires provider MessageSid (Twilio accepted the send).
 */
function liveOutboundWhere(
  peerE164: string,
  platformToE164: string | null | undefined,
  since: Date,
  until: Date,
): Prisma.SmsMessageWhereInput {
  const fromFilter: Prisma.SmsMessageWhereInput["fromE164"] = platformToE164
    ? platformToE164
    : { not: null };

  return {
    direction: "OUTBOUND",
    toE164: peerE164,
    ownerId: { not: null },
    provider: "TWILIO",
    providerMessageSid: { not: null },
    status: { notIn: ["DRY_RUN", "FAILED"] },
    createdAt: { gte: since, lte: until },
    // Unknown sending numbers cannot false-match (null From excluded).
    fromE164: fromFilter,
  };
}

/**
 * Attribute an inbound SMS to at most one owner.
 * Considers all eligible live candidates; ambiguous → unattributed.
 */
export async function attributeInboundSms(
  peerE164OrInput: string | AttributeInboundInput,
): Promise<InboundAttribution> {
  const input: AttributeInboundInput =
    typeof peerE164OrInput === "string"
      ? { peerE164: peerE164OrInput }
      : peerE164OrInput;
  const { peerE164, platformToE164 } = input;
  const asOf = input.asOf ?? new Date();
  const since = new Date(asOf.getTime() - RECENT_OUTBOUND_MS);
  const liveWhere = liveOutboundWhere(peerE164, platformToE164, since, asOf);

  // All distinct live owners (no take/limit — must not hide candidates).
  const ownerRows = await prisma.smsMessage.findMany({
    where: liveWhere,
    distinct: ["ownerId"],
    select: { ownerId: true },
  });
  const owners = [
    ...new Set(ownerRows.map((r) => r.ownerId).filter((id): id is string => !!id)),
  ];

  if (owners.length > 1) {
    return { kind: "unattributed", reason: "ambiguous_outbound_owners" };
  }

  if (owners.length === 0) {
    // Dry-run-only threads / messages must not create a live match.
    return { kind: "unattributed", reason: "no_match" };
  }

  const ownerId = owners[0]!;

  // Prefer a live-backed thread for this sole owner (dry-run-only threads ignored
  // because liveWhere already requires non-DRY_RUN messages with threadId).
  const liveThreaded = await prisma.smsMessage.findFirst({
    where: {
      ...liveWhere,
      ownerId,
      threadId: { not: null },
    },
    orderBy: { createdAt: "desc" },
    select: { threadId: true, customerId: true },
  });

  if (liveThreaded?.threadId) {
    const thread = await prisma.smsThread.findFirst({
      where: { id: liveThreaded.threadId, ownerId, peerE164 },
      select: { id: true, ownerId: true, customerId: true },
    });
    if (thread) {
      return {
        kind: "thread",
        ownerId: thread.ownerId,
        threadId: thread.id,
        customerId: thread.customerId ?? liveThreaded.customerId,
      };
    }
  }

  const recent = await prisma.smsMessage.findFirst({
    where: { ...liveWhere, ownerId },
    orderBy: { createdAt: "desc" },
    select: { customerId: true },
  });

  return {
    kind: "recent_outbound",
    ownerId,
    customerId: recent?.customerId ?? null,
  };
}
