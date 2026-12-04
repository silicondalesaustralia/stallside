/**
 * Practice-mode synthetic inbound for two-way SMS.
 * Never calls Twilio; never influences live attribution (DRY_RUN provider).
 * Must not mutate genuine unread / archive / consent state.
 */

import { prisma } from "@/lib/prisma";
import { normalizeToE164 } from "./phone";
import { SMS_STATUS } from "./status";
import { smsPreview } from "./conversations";

export type PracticeInboundResult =
  | { ok: true; messageId: string; threadId: string }
  | { ok: false; reason: string };

/**
 * Inject a synthetic inbound message into an owner thread (practice only).
 * Isolated from live attribution — provider DRY_RUN, attribution practice_synthetic.
 * Does not bump genuine unreadCount, does not unarchive, does not touch consent.
 */
export async function injectPracticeInboundSms(input: {
  ownerId: string;
  customerId: string;
  body: string;
  /** Stable id → providerMessageSid practice:<ownerId>:<requestId> */
  requestId: string;
}): Promise<PracticeInboundResult> {
  const body = input.body.trim();
  if (!body) return { ok: false, reason: "empty_body" };
  if (body.length > 1000) return { ok: false, reason: "body_too_long" };
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(input.requestId)) {
    return { ok: false, reason: "bad_request_id" };
  }

  const customer = await prisma.customer.findFirst({
    where: { id: input.customerId, ownerId: input.ownerId },
    select: { id: true, phone: true, name: true },
  });
  if (!customer) return { ok: false, reason: "customer_not_found" };

  const peerE164 = normalizeToE164(customer.phone);
  if (!peerE164) return { ok: false, reason: "missing_phone" };

  const providerMessageSid = `practice:${input.ownerId}:${input.requestId}`;
  const platformTo = (process.env.TWILIO_SMS_FROM || "+61000000000").trim();

  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.smsMessage.findUnique({
        where: { providerMessageSid },
        select: { id: true, threadId: true },
      });
      if (existing?.threadId) {
        return {
          ok: true as const,
          messageId: existing.id,
          threadId: existing.threadId,
        };
      }

      const now = new Date();
      // Practice must not bump genuine unreadCount or clear archivedAt.
      const thread = await tx.smsThread.upsert({
        where: { ownerId_peerE164: { ownerId: input.ownerId, peerE164 } },
        create: {
          ownerId: input.ownerId,
          customerId: customer.id,
          peerE164,
          lastMessageAt: now,
          lastInboundAt: now,
          unreadCount: 0,
          lastPreview: smsPreview(`[practice] ${body}`),
        },
        update: {
          customerId: customer.id,
          lastMessageAt: now,
          lastInboundAt: now,
          lastPreview: smsPreview(`[practice] ${body}`),
        },
      });

      const message = await tx.smsMessage.create({
        data: {
          ownerId: input.ownerId,
          customerId: customer.id,
          threadId: thread.id,
          direction: "INBOUND",
          toE164: platformTo,
          fromE164: peerE164,
          body,
          purpose: "SYSTEM",
          provider: "DRY_RUN",
          providerMessageSid,
          status: SMS_STATUS.RECEIVED,
          attribution: "practice_synthetic",
          segmentCount: 1,
        },
      });

      await tx.notification.create({
        data: {
          ownerId: input.ownerId,
          type: "SMS_INBOUND",
          status: "OPEN",
          title: "New SMS reply (practice)",
          message: `${customer.name || peerE164}: ${smsPreview(body)}`,
          metadata: {
            threadId: thread.id,
            messageId: message.id,
            customerId: customer.id,
            peerE164,
            practice: true,
          },
        },
      });

      return { ok: true as const, messageId: message.id, threadId: thread.id };
    });
  } catch {
    const existing = await prisma.smsMessage.findUnique({
      where: { providerMessageSid },
      select: { id: true, threadId: true },
    });
    if (existing?.threadId) {
      return { ok: true, messageId: existing.id, threadId: existing.threadId };
    }
    return { ok: false, reason: "inject_failed" };
  }
}
