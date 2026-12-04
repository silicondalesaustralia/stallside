/**
 * Shared platform From — inbound attribution.
 *
 * Never assume 1:1 owner↔From. Prefer recent outbound / existing thread;
 * otherwise leave unattributed (do not mutate cross-tenant consent).
 */

import { prisma } from "@/lib/prisma";

export type InboundAttribution =
  | { kind: "thread"; ownerId: string; threadId: string; customerId: string | null }
  | { kind: "recent_outbound"; ownerId: string; customerId: string | null }
  | { kind: "unattributed" };

const RECENT_OUTBOUND_MS = 14 * 24 * 60 * 60 * 1000;

export async function attributeInboundSms(peerE164: string): Promise<InboundAttribution> {
  const thread = await prisma.smsThread.findFirst({
    where: { peerE164 },
    orderBy: { lastMessageAt: "desc" },
    select: { id: true, ownerId: true, customerId: true },
  });
  if (thread) {
    return {
      kind: "thread",
      ownerId: thread.ownerId,
      threadId: thread.id,
      customerId: thread.customerId,
    };
  }

  const since = new Date(Date.now() - RECENT_OUTBOUND_MS);
  const recent = await prisma.smsMessage.findFirst({
    where: {
      direction: "OUTBOUND",
      toE164: peerE164,
      ownerId: { not: null },
      createdAt: { gte: since },
    },
    orderBy: { createdAt: "desc" },
    select: { ownerId: true, customerId: true },
  });
  if (recent?.ownerId) {
    return {
      kind: "recent_outbound",
      ownerId: recent.ownerId,
      customerId: recent.customerId,
    };
  }

  return { kind: "unattributed" };
}
