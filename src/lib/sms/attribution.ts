/**
 * Shared platform From — inbound attribution.
 *
 * Never assume 1:1 owner↔From. Prefer recent live outbound / existing thread;
 * when multiple owners match, leave unattributed (do not guess).
 *
 * Phase 2 provider notes (not implemented here):
 * - Prefer Twilio Messaging Service Advanced Opt-Out / keyword webhooks over app-level STOP parsing alone.
 * - Suppress delivery to numbers on provider-level block lists / carrier scrap lists.
 * - Deduplicate inbound webhooks by MessageSid before attribution.
 * - Filter by Messaging Service / receiving platform number (toE164) so shared pools stay scoped.
 */

import { prisma } from "@/lib/prisma";

export type InboundAttribution =
  | { kind: "thread"; ownerId: string; threadId: string; customerId: string | null }
  | { kind: "recent_outbound"; ownerId: string; customerId: string | null }
  | { kind: "unattributed"; reason?: string };

const RECENT_OUTBOUND_MS = 14 * 24 * 60 * 60 * 1000;

export type AttributeInboundInput = {
  /** Customer handset E.164 (inbound From). */
  peerE164: string;
  /** Platform receiving number (inbound To). Used to scope shared-pool matches. */
  platformToE164?: string | null;
};

/**
 * Attribute an inbound SMS to at most one owner.
 * Dry-run outbound rows are excluded from live inbound attribution.
 * Ambiguous multi-owner matches → unattributed.
 */
export async function attributeInboundSms(
  peerE164OrInput: string | AttributeInboundInput,
): Promise<InboundAttribution> {
  const input: AttributeInboundInput =
    typeof peerE164OrInput === "string"
      ? { peerE164: peerE164OrInput }
      : peerE164OrInput;
  const { peerE164, platformToE164 } = input;

  const threads = await prisma.smsThread.findMany({
    where: { peerE164 },
    orderBy: { lastMessageAt: "desc" },
    select: { id: true, ownerId: true, customerId: true },
    take: 20,
  });
  const threadOwners = [...new Set(threads.map((t) => t.ownerId))];
  if (threadOwners.length > 1) {
    return { kind: "unattributed", reason: "ambiguous_thread_owners" };
  }
  if (threads[0] && threadOwners.length === 1) {
    return {
      kind: "thread",
      ownerId: threads[0].ownerId,
      threadId: threads[0].id,
      customerId: threads[0].customerId,
    };
  }

  const since = new Date(Date.now() - RECENT_OUTBOUND_MS);
  const recent = await prisma.smsMessage.findMany({
    where: {
      direction: "OUTBOUND",
      toE164: peerE164,
      ownerId: { not: null },
      // Live inbound must not attribute via dry-run foundations traffic.
      provider: { not: "DRY_RUN" },
      status: { not: "DRY_RUN" },
      createdAt: { gte: since },
      ...(platformToE164
        ? {
            OR: [{ fromE164: platformToE164 }, { fromE164: null }],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    select: { ownerId: true, customerId: true, fromE164: true },
    take: 50,
  });

  const scoped = platformToE164
    ? recent.filter((r) => !r.fromE164 || r.fromE164 === platformToE164)
    : recent;

  const owners = [
    ...new Set(scoped.map((r) => r.ownerId).filter((id): id is string => !!id)),
  ];
  if (owners.length > 1) {
    return { kind: "unattributed", reason: "ambiguous_outbound_owners" };
  }
  if (owners.length === 1) {
    const hit = scoped.find((r) => r.ownerId === owners[0]);
    return {
      kind: "recent_outbound",
      ownerId: owners[0],
      customerId: hit?.customerId ?? null,
    };
  }

  return { kind: "unattributed", reason: "no_match" };
}
