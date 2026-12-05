/**
 * Phase 7 — owner-scoped two-way SMS conversation helpers.
 *
 * Unattributed inbound (ownerId null) is never listed. Practice / dry-run
 * messages are visible to the owning vendor but never feed live attribution
 * and must not mutate genuine unread / archive / consent state.
 */

import type { Prisma, SmsPurpose } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { composeFinalSmsBody } from "./body";
import { assertCanSendSms } from "./consent";
import { getOwnerCustomer } from "./consent-db";
import { isSmsFeatureVisibleForOwner, isSmsSendingEnabled } from "./flags";
import { consumeSmsCredits } from "./ledger";
import { analyzeSmsBody } from "./segments";
import { SMS_STATUS } from "./status";
import { isPeerPlatformSuppressed } from "./suppression";

const PREVIEW_MAX = 140;
const MESSAGE_PAGE_DEFAULT = 40;
const LIST_PAGE_DEFAULT = 25;

/**
 * Phase 8A Option A — live conversation replies use MARKETING purpose so
 * free-text cannot bypass marketing consent via TRANSACTIONAL classification.
 * Practice replies already use the same purpose.
 */
export const LIVE_CONVERSATION_REPLY_PURPOSE: SmsPurpose = "MARKETING";

export function smsPreview(body: string): string {
  const t = body.replace(/\s+/g, " ").trim();
  if (t.length <= PREVIEW_MAX) return t;
  return `${t.slice(0, PREVIEW_MAX - 1)}…`;
}

export function isPracticeSmsAttribution(attribution: string | null | undefined): boolean {
  if (!attribution) return false;
  return (
    attribution === "practice_synthetic" ||
    attribution === "conversation_reply_practice" ||
    attribution.startsWith("practice_")
  );
}

export type SmsConversationListItem = {
  id: string;
  peerE164: string;
  customerId: string | null;
  customerName: string | null;
  customerEmail: string | null;
  smsOptedOut: boolean;
  platformSuppressed: boolean;
  lastMessageAt: Date;
  lastInboundAt: Date | null;
  lastPreview: string | null;
  /** Genuine (non-practice) unread inbound count. */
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
  isPractice: boolean;
};

async function backfillThreadPreviews(
  ownerId: string,
  threadIds: string[],
): Promise<Map<string, string>> {
  const filled = new Map<string, string>();
  if (!threadIds.length) return filled;

  const need = await prisma.smsThread.findMany({
    where: { ownerId, id: { in: threadIds }, lastPreview: null },
    select: { id: true },
  });
  if (!need.length) return filled;

  for (const row of need) {
    const last = await prisma.smsMessage.findFirst({
      where: { ownerId, threadId: row.id },
      orderBy: { createdAt: "desc" },
      select: { body: true },
    });
    if (!last?.body) continue;
    const preview = smsPreview(last.body);
    await prisma.smsThread.updateMany({
      where: { id: row.id, ownerId, lastPreview: null },
      data: { lastPreview: preview },
    });
    filled.set(row.id, preview);
  }
  return filled;
}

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
): Promise<{ rows: SmsConversationListItem[]; total: number; page: number; pageCount: number }> {
  const take = Math.min(50, Math.max(1, opts.take ?? LIST_PAGE_DEFAULT));
  const skip = Math.max(0, opts.skip ?? 0);
  const page = Math.floor(skip / take) + 1;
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
      // Historical message body search (owner-scoped only).
      {
        messages: {
          some: {
            ownerId,
            body: { contains: q, mode: "insensitive" },
          },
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
              where: { ownerId },
              orderBy: { createdAt: "desc" },
              take: 1,
              select: { id: true },
            },
          },
        },
      },
    }),
  ]);

  const filled = await backfillThreadPreviews(
    ownerId,
    threads.filter((t) => !t.lastPreview).map((t) => t.id),
  );

  const peers = [...new Set(threads.map((t) => t.peerE164))];
  const suppressions = peers.length
    ? await prisma.smsPlatformSuppression.findMany({
        where: { peerE164: { in: peers }, clearedAt: null },
        select: { peerE164: true },
      })
    : [];
  const suppressed = new Set(suppressions.map((s) => s.peerE164));

  const pageCount = Math.max(1, Math.ceil(total / take) || 1);

  return {
    total,
    page,
    pageCount,
    rows: threads.map((t) => ({
      id: t.id,
      peerE164: t.peerE164,
      customerId: t.customerId,
      customerName: t.customer?.name ?? null,
      customerEmail: t.customer?.email ?? null,
      smsOptedOut: t.customer?.smsOptedOut ?? false,
      platformSuppressed: suppressed.has(t.peerE164),
      lastMessageAt: t.lastMessageAt,
      lastInboundAt: t.lastInboundAt,
      lastPreview: filled.get(t.id) ?? t.lastPreview,
      unreadCount: t.unreadCount,
      archivedAt: t.archivedAt,
      recentOrderId: t.customer?.orders[0]?.id ?? null,
    })),
  };
}

export async function getOwnerSmsConversation(
  ownerId: string,
  threadId: string,
  opts: {
    /** Load messages newer than this cursor (exclusive) — not used for first page. */
    before?: Date | null;
    take?: number;
  } = {},
): Promise<{
  thread: SmsConversationListItem;
  messages: SmsConversationMessage[];
  hasOlder: boolean;
  oldestCursor: string | null;
} | null> {
  const take = Math.min(100, Math.max(1, opts.take ?? MESSAGE_PAGE_DEFAULT));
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
            where: { ownerId },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { id: true },
          },
        },
      },
    },
  });
  if (!thread) return null;

  if (!thread.lastPreview) {
    const filled = await backfillThreadPreviews(ownerId, [thread.id]);
    if (filled.has(thread.id)) thread.lastPreview = filled.get(thread.id)!;
  }

  const messageWhere: Prisma.SmsMessageWhereInput = {
    ownerId,
    threadId: thread.id,
  };
  if (opts.before) {
    messageWhere.createdAt = { lt: opts.before };
  }

  // Newest first; UI renders top→bottom as newest→older. "Load older" pages further back.
  const messagesDesc = await prisma.smsMessage.findMany({
    where: messageWhere,
    orderBy: { createdAt: "desc" },
    take: take + 1,
  });
  const hasOlder = messagesDesc.length > take;
  const page = hasOlder ? messagesDesc.slice(0, take) : messagesDesc;

  const suppressed = await isPeerPlatformSuppressed(thread.peerE164);

  return {
    thread: {
      id: thread.id,
      peerE164: thread.peerE164,
      customerId: thread.customerId,
      customerName: thread.customer?.name ?? null,
      customerEmail: thread.customer?.email ?? null,
      smsOptedOut: thread.customer?.smsOptedOut ?? false,
      platformSuppressed: suppressed,
      lastMessageAt: thread.lastMessageAt,
      lastInboundAt: thread.lastInboundAt,
      lastPreview: thread.lastPreview,
      unreadCount: thread.unreadCount,
      archivedAt: thread.archivedAt,
      recentOrderId: thread.customer?.orders[0]?.id ?? null,
    },
    messages: page.map((m) => ({
      id: m.id,
      direction: m.direction,
      body: m.body,
      status: m.status,
      purpose: m.purpose,
      provider: m.provider,
      segmentCount: m.segmentCount,
      attribution: m.attribution,
      createdAt: m.createdAt,
      isPractice: isPracticeSmsAttribution(m.attribution) || m.provider === "DRY_RUN",
      isOptOutKeyword:
        m.direction === "INBOUND" &&
        (m.attribution?.startsWith("optout:") === true ||
          (m.purpose === "SYSTEM" &&
            /^(stop|start|help|unsubscribe|cancel|end|quit)\b/i.test(m.body.trim()))),
    })),
    hasOlder,
    oldestCursor: page.length ? page[page.length - 1]!.createdAt.toISOString() : null,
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
 * Practice reply on a conversation thread (dry-run only).
 * Uses MARKETING purpose so free-text cannot bypass marketing consent (Option A).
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
    select: { id: true, customerId: true, peerE164: true },
  });
  if (!thread) return { ok: false, reason: "thread_not_found" };
  if (!thread.customerId) return { ok: false, reason: "customer_required" };

  const customer = await getOwnerCustomer(input.ownerId, thread.customerId);
  if (!customer) return { ok: false, reason: "customer_not_found" };
  if (customer.ownerId !== input.ownerId) return { ok: false, reason: "tenant_mismatch" };

  if (await isPeerPlatformSuppressed(thread.peerE164)) {
    return { ok: false, reason: "platform_suppressed" };
  }

  // Do not classify free-text as TRANSACTIONAL to bypass marketing consent.
  const gate = assertCanSendSms(customer, "MARKETING");
  if (!gate.ok) return { ok: false, reason: gate.reason };
  if (gate.toE164 !== thread.peerE164) {
    return { ok: false, reason: "phone_mismatch" };
  }

  const draft = input.body.trim();
  if (!draft) return { ok: false, reason: "empty_body" };
  if (draft.length > 1000) return { ok: false, reason: "body_too_long" };

  const finalBody = composeFinalSmsBody({
    purpose: "MARKETING",
    body: draft,
    businessName: input.businessName,
  });
  const segmentCount = Math.max(1, analyzeSmsBody(finalBody).segmentCount);
  const actionId = `sms:${input.idempotencyKey}`;
  const mode = "practice" as const;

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
          threadId: true,
          toE164: true,
          attribution: true,
        },
      });
      if (existing) {
        const same =
          existing.customerId === customer.id &&
          existing.threadId === thread.id &&
          existing.toE164 === gate.toE164 &&
          existing.body === finalBody &&
          existing.purpose === "MARKETING" &&
          existing.segmentCount === segmentCount &&
          existing.attribution === "conversation_reply_practice";
        if (!same) {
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
          purpose: "MARKETING",
          provider: "DRY_RUN",
          status: SMS_STATUS.DRY_RUN,
          idempotencyKey: input.idempotencyKey,
          segmentCount,
          attribution: "conversation_reply_practice",
        },
      });

      // Practice reply: update preview/timestamp only — do not clear genuine unread
      // or unarchive (practice must not mutate genuine inbox state).
      await tx.smsThread.update({
        where: { id: thread.id },
        data: {
          lastMessageAt: now,
          lastPreview: smsPreview(`[practice] ${finalBody}`),
          customerId: customer.id,
        },
      });

      void mode;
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

/**
 * Live conversation reply path (Phase 8A Option A).
 * Classifies as MARKETING so consent cannot be bypassed.
 * Hard-blocked while SMS_SENDING_ENABLED is OFF (default) — no Twilio HTTP.
 */
export async function replyOwnerSmsConversationLive(input: {
  ownerId: string;
  threadId: string;
  body: string;
  businessName: string;
  idempotencyKey: string;
  isPro?: boolean;
}): Promise<ConversationReplyResult> {
  if (!isSmsSendingEnabled()) {
    return { ok: false, reason: "sending_disabled" };
  }

  // Same consent + purpose gates as practice; live Twilio path stays behind
  // send-live / allowlists once an explicit live GO flips the kill-switch.
  const thread = await prisma.smsThread.findFirst({
    where: { id: input.threadId, ownerId: input.ownerId },
    select: { id: true, customerId: true, peerE164: true },
  });
  if (!thread) return { ok: false, reason: "thread_not_found" };
  if (!thread.customerId) return { ok: false, reason: "customer_required" };

  const customer = await getOwnerCustomer(input.ownerId, thread.customerId);
  if (!customer) return { ok: false, reason: "customer_not_found" };
  if (customer.ownerId !== input.ownerId) return { ok: false, reason: "tenant_mismatch" };

  if (await isPeerPlatformSuppressed(thread.peerE164)) {
    return { ok: false, reason: "platform_suppressed" };
  }

  const gate = assertCanSendSms(customer, LIVE_CONVERSATION_REPLY_PURPOSE);
  if (!gate.ok) return { ok: false, reason: gate.reason };
  if (gate.toE164 !== thread.peerE164) {
    return { ok: false, reason: "phone_mismatch" };
  }

  const draft = input.body.trim();
  if (!draft) return { ok: false, reason: "empty_body" };
  if (draft.length > 1000) return { ok: false, reason: "body_too_long" };

  // Compose with MARKETING footer rules; actual provider send is a later live GO.
  void composeFinalSmsBody({
    purpose: LIVE_CONVERSATION_REPLY_PURPOSE,
    body: draft,
    businessName: input.businessName,
  });
  void input.idempotencyKey;
  void input.isPro;

  // Kill-switch already checked above; refuse to invent a live send path here.
  return { ok: false, reason: "live_reply_not_enabled" };
}

export async function countOwnerUnreadSmsConversations(ownerId: string): Promise<number> {
  const agg = await prisma.smsThread.aggregate({
    where: { ownerId, archivedAt: null, unreadCount: { gt: 0 } },
    _sum: { unreadCount: true },
  });
  return agg._sum.unreadCount ?? 0;
}

/** Practice simulator is only for businesses that already pass SMS feature visibility. */
export function isSmsPracticeSimulatorAllowedForOwner(owner: {
  ownerId: string;
  contactEmail?: string | null;
  userEmail?: string | null;
  standSlugs?: readonly string[] | null;
}): boolean {
  return isSmsFeatureVisibleForOwner(owner);
}
