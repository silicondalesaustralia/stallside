/**
 * Phase 7 — owner-scoped two-way SMS conversation helpers.
 *
 * Unattributed inbound (ownerId null) is never listed. Practice / dry-run
 * messages are visible to the owning vendor but never feed live attribution.
 */

import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { composeFinalSmsBody } from "./body";
import { assertCanSendSms } from "./consent";
import { getOwnerCustomer } from "./consent-db";
import { consumeSmsCredits } from "./ledger";
import { analyzeSmsBody } from "./segments";
import { SMS_STATUS } from "./status";

const PREVIEW_MAX = 140;

export function smsPreview(body: string): string {
  const t = body.replace(/\s+/g, " ").trim();
  if (t.length <= PREVIEW_MAX) return t;
  return `${t.slice(0, PREVIEW_MAX - 1)}…`;
}

export type SmsConversationListItem = {
  id: string;
  peerE164: string;
  customerId: string | null;
  customerName: string | null;
  customerEmail: string | null;
  smsOptedOut: boolean;
  lastMessageAt: Date;
  lastInboundAt: Date | null;
  lastPreview: string | null;
  unreadCount: number;
  archivedAt: Date | null;
  recentOrderId: string | null;
};

export type SmsConversationMessage = {
  id: string;
  direction: "INBOUND" | "OUTBOUND";
  body: string;
  status: string;
  purpose: string;
  provider: string;
  segmentCount: number;
  attribution: string | null;
  createdAt: Date;
  isOptOutKeyword: boolean;
};

export async function listOwnerSmsConversations(
  ownerId: string,
  opts: {
    q?: string;
    includeArchived?: boolean;
    archivedOnly?: boolean;
    unreadOnly?: boolean;
    take?: number;
    skip?: number;
  } = {},
): Promise<{ rows: SmsConversationListItem[]; total: number }> {
  const take = Math.min(50, Math.max(1, opts.take ?? 30));
  const skip = Math.max(0, opts.skip ?? 0);
  const q = opts.q?.trim();

  const where: Prisma.SmsThreadWhereInput = { ownerId };
  if (opts.archivedOnly) {
    where.archivedAt = { not: null };
  } else if (!opts.includeArchived) {
    where.archivedAt = null;
  }
  if (opts.unreadOnly) {
    where.unreadCount = { gt: 0 };
  }
  if (q) {
    where.OR = [
      { peerE164: { contains: q } },
      { lastPreview: { contains: q, mode: "insensitive" } },
      {
        customer: {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { phone: { contains: q } },
          ],
        },
      },
    ];
  }

  const [total, threads] = await Promise.all([
    prisma.smsThread.count({ where }),
    prisma.smsThread.findMany({
      where,
      orderBy: [{ unreadCount: "desc" }, { lastMessageAt: "desc" }],
      take,
      skip,
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            smsOptedOut: true,
            orders: {
              orderBy: { createdAt: "desc" },
              take: 1,
              select: { id: true },
            },
          },
        },
      },
    }),
  ]);

  return {
    total,
    rows: threads.map((t) => ({
      id: t.id,
      peerE164: t.peerE164,
      customerId: t.customerId,
      customerName: t.customer?.name ?? null,
      customerEmail: t.customer?.email ?? null,
      smsOptedOut: t.customer?.smsOptedOut ?? false,
      lastMessageAt: t.lastMessageAt,
      lastInboundAt: t.lastInboundAt,
      lastPreview: t.lastPreview,
      unreadCount: t.unreadCount,
      archivedAt: t.archivedAt,
      recentOrderId: t.customer?.orders[0]?.id ?? null,
    })),
  };
}

export async function getOwnerSmsConversation(
  ownerId: string,
  threadId: string,
): Promise<{
  thread: SmsConversationListItem;
  messages: SmsConversationMessage[];
} | null> {
  const thread = await prisma.smsThread.findFirst({
    where: { id: threadId, ownerId },
    include: {
      customer: {
        select: {
          id: true,
          name: true,
          email: true,
          smsOptedOut: true,
          orders: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { id: true },
          },
        },
      },
      messages: {
        // Owner-scoped only — never surface null-owner / other-tenant rows.
        where: { ownerId },
        orderBy: { createdAt: "asc" },
        take: 200,
      },
    },
  });
  if (!thread) return null;

  return {
    thread: {
      id: thread.id,
      peerE164: thread.peerE164,
      customerId: thread.customerId,
      customerName: thread.customer?.name ?? null,
      customerEmail: thread.customer?.email ?? null,
      smsOptedOut: thread.customer?.smsOptedOut ?? false,
      lastMessageAt: thread.lastMessageAt,
      lastInboundAt: thread.lastInboundAt,
      lastPreview: thread.lastPreview,
      unreadCount: thread.unreadCount,
      archivedAt: thread.archivedAt,
      recentOrderId: thread.customer?.orders[0]?.id ?? null,
    },
    messages: thread.messages.map((m) => ({
      id: m.id,
      direction: m.direction,
      body: m.body,
      status: m.status,
      purpose: m.purpose,
      provider: m.provider,
      segmentCount: m.segmentCount,
      attribution: m.attribution,
      createdAt: m.createdAt,
      isOptOutKeyword:
        m.direction === "INBOUND" &&
        (m.attribution?.startsWith("optout:") === true ||
          (m.purpose === "SYSTEM" &&
            /^(stop|start|help|unsubscribe|cancel|end|quit)\b/i.test(m.body.trim()))),
    })),
  };
}

export async function markOwnerSmsConversationRead(
  ownerId: string,
  threadId: string,
): Promise<boolean> {
  const res = await prisma.smsThread.updateMany({
    where: { id: threadId, ownerId },
    data: { unreadCount: 0 },
  });
  if (res.count === 0) return false;

  await prisma.notification.updateMany({
    where: {
      ownerId,
      type: "SMS_INBOUND",
      isRead: false,
      metadata: { path: ["threadId"], equals: threadId },
    },
    data: { isRead: true, readAt: new Date(), status: "ACTIONED" },
  });
  return true;
}

export async function setOwnerSmsConversationArchived(
  ownerId: string,
  threadId: string,
  archived: boolean,
): Promise<boolean> {
  const res = await prisma.smsThread.updateMany({
    where: { id: threadId, ownerId },
    data: { archivedAt: archived ? new Date() : null },
  });
  return res.count > 0;
}

export type ConversationReplyResult =
  | {
      ok: true;
      messageId: string;
      segmentCount: number;
      finalBody: string;
      replayed?: boolean;
    }
  | { ok: false; reason: string };

/**
 * Practice reply on a conversation thread (dry-run only). TRANSACTIONAL purpose
 * so marketing opt-in is not required; STOP still blocks. Never Twilio.
 */
export async function replyOwnerSmsConversationDryRun(input: {
  ownerId: string;
  threadId: string;
  body: string;
  businessName: string;
  idempotencyKey: string;
  isPro?: boolean;
}): Promise<ConversationReplyResult> {
  const thread = await prisma.smsThread.findFirst({
    where: { id: input.threadId, ownerId: input.ownerId },
    select: { id: true, customerId: true, peerE164: true, archivedAt: true },
  });
  if (!thread) return { ok: false, reason: "thread_not_found" };
  if (!thread.customerId) return { ok: false, reason: "customer_required" };

  const customer = await getOwnerCustomer(input.ownerId, thread.customerId);
  if (!customer) return { ok: false, reason: "customer_not_found" };
  if (customer.ownerId !== input.ownerId) return { ok: false, reason: "tenant_mismatch" };

  const gate = assertCanSendSms(customer, "TRANSACTIONAL");
  if (!gate.ok) return { ok: false, reason: gate.reason };
  if (gate.toE164 !== thread.peerE164) {
    return { ok: false, reason: "phone_mismatch" };
  }

  const draft = input.body.trim();
  if (!draft) return { ok: false, reason: "empty_body" };
  if (draft.length > 1000) return { ok: false, reason: "body_too_long" };

  const finalBody = composeFinalSmsBody({
    purpose: "TRANSACTIONAL",
    body: draft,
    businessName: input.businessName,
  });
  const segmentCount = Math.max(1, analyzeSmsBody(finalBody).segmentCount);
  const actionId = `sms:${input.idempotencyKey}`;

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Owner" WHERE id = ${input.ownerId} FOR UPDATE`;

      const existing = await tx.smsMessage.findFirst({
        where: { ownerId: input.ownerId, idempotencyKey: input.idempotencyKey },
        select: {
          id: true,
          body: true,
          segmentCount: true,
          customerId: true,
          purpose: true,
        },
      });
      if (existing) {
        if (
          existing.customerId !== customer.id ||
          existing.body !== finalBody ||
          existing.purpose !== "TRANSACTIONAL" ||
          existing.segmentCount !== segmentCount
        ) {
          return { ok: false as const, reason: "idempotency_conflict" };
        }
        return {
          ok: true as const,
          messageId: existing.id,
          segmentCount: existing.segmentCount,
          finalBody: existing.body,
          replayed: true,
        };
      }

      await consumeSmsCredits({
        ownerId: input.ownerId,
        isPro: input.isPro ?? false,
        actionId,
        segments: segmentCount,
        mode: "dry_run",
        db: tx,
      });

      const now = new Date();
      const message = await tx.smsMessage.create({
        data: {
          ownerId: input.ownerId,
          customerId: customer.id,
          threadId: thread.id,
          direction: "OUTBOUND",
          toE164: gate.toE164,
          fromE164: process.env.TWILIO_SMS_FROM || null,
          body: finalBody,
          purpose: "TRANSACTIONAL",
          provider: "DRY_RUN",
          status: SMS_STATUS.DRY_RUN ?? "DRY_RUN",
          idempotencyKey: input.idempotencyKey,
          segmentCount,
          attribution: "conversation_reply_practice",
        },
      });

      await tx.smsThread.update({
        where: { id: thread.id },
        data: {
          lastMessageAt: now,
          lastPreview: smsPreview(finalBody),
          unreadCount: 0,
          customerId: customer.id,
          archivedAt: null,
        },
      });

      return {
        ok: true as const,
        messageId: message.id,
        segmentCount,
        finalBody,
      };
    });
  } catch {
    const existing = await prisma.smsMessage.findFirst({
      where: { ownerId: input.ownerId, idempotencyKey: input.idempotencyKey },
      select: { id: true, body: true, segmentCount: true },
    });
    if (existing) {
      return {
        ok: true,
        messageId: existing.id,
        segmentCount: existing.segmentCount,
        finalBody: existing.body,
        replayed: true,
      };
    }
    return { ok: false, reason: "send_failed" };
  }
}

export async function countOwnerUnreadSmsConversations(ownerId: string): Promise<number> {
  const agg = await prisma.smsThread.aggregate({
    where: { ownerId, archivedAt: null, unreadCount: { gt: 0 } },
    _sum: { unreadCount: true },
  });
  return agg._sum.unreadCount ?? 0;
}
