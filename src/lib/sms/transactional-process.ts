import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { sendOwnerSmsDryRun } from "./send";
import { assertCanSendSms } from "./consent";
import { getOwnerCustomer } from "./consent-db";
import { isPeerPlatformSuppressed } from "./suppression";
import { automationTemplateId } from "./automations";
import { renderTransactionalSmsTemplate } from "./templates";
import { buildTransactionalSmsVars } from "./transactional-vars";
import { customerFirstName } from "./personalize";
import { isSmsSendingEnabled } from "./flags";
import { ownerIdHasProAccess } from "@/lib/owner-pro-access";
import { linkOrderToCustomer } from "@/lib/catalogue/customers";
import { ownerAllowedForTransactionalSms } from "./transactional-allowlist";
import type { SmsAutomationKey } from "@/generated/prisma/client";

const STALE_CLAIM_MS = 10 * 60_000;

function payloadOf(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
}

function isPracticeTestPayload(payload: Record<string, unknown>): boolean {
  return payload.source === "practice_test";
}

async function resolveCustomerForOrder(order: {
  id: string;
  ownerId: string;
  customerId: string | null;
  receiptEmail: string | null;
  customerName: string | null;
  customerPhone: string | null;
}): Promise<string | null> {
  if (order.customerId) return order.customerId;
  try {
    const linked = await linkOrderToCustomer({
      orderId: order.id,
      ownerId: order.ownerId,
      email: order.receiptEmail,
      name: order.customerName,
      phone: order.customerPhone,
    });
    return linked?.id ?? null;
  } catch {
    return null;
  }
}

async function orderStillEligibleForReminder(
  orderId: string,
  ownerId: string,
  expectedCollectionAtIso?: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const order = await prisma.order.findFirst({
    where: { id: orderId, ownerId },
    select: {
      paymentStatus: true,
      collectionAt: true,
      collectionStatus: true,
      fulfilment: { select: { fulfilmentStatus: true } },
    },
  });
  if (!order) return { ok: false, reason: "order_not_found" };
  if (
    order.paymentStatus === "CANCELLED" ||
    order.paymentStatus === "REFUNDED" ||
    order.paymentStatus === "FAILED" ||
    order.paymentStatus === "EXPIRED"
  ) {
    return { ok: false, reason: "order_not_active" };
  }
  const fulfilment = order.fulfilment?.fulfilmentStatus;
  if (
    fulfilment === "CANCELLED" ||
    fulfilment === "COLLECTED" ||
    fulfilment === "DELIVERED"
  ) {
    return { ok: false, reason: "already_completed" };
  }
  if (order.collectionStatus === "COLLECTED") {
    return { ok: false, reason: "already_collected" };
  }
  if (!order.collectionAt) return { ok: false, reason: "no_collection_at" };
  if (expectedCollectionAtIso) {
    if (order.collectionAt.toISOString() !== expectedCollectionAtIso) {
      return { ok: false, reason: "collection_changed" };
    }
  }
  if (order.collectionAt.getTime() <= Date.now() - 60_000) {
    return { ok: false, reason: "collection_past" };
  }
  return { ok: true };
}

async function recoverStaleClaims(ownerId?: string): Promise<number> {
  const res = await prisma.smsAutomationOutbox.updateMany({
    where: {
      status: "PROCESSING",
      claimedAt: { lt: new Date(Date.now() - STALE_CLAIM_MS) },
      messageId: null,
      ...(ownerId ? { ownerId } : {}),
    },
    data: { status: "PENDING", claimToken: null, claimedAt: null },
  });
  return res.count;
}

/**
 * Process due PENDING transactional outbox rows (practice dry-run only).
 * Exclusive claim; never calls Twilio.
 */
export async function processTransactionalSmsOutbox(opts?: {
  ownerId?: string;
  limit?: number;
  ownerAllowed?: (ownerId: string) => Promise<boolean>;
  /** Restrict to a single outbox id (practice test isolation). */
  onlyOutboxId?: string;
  /** When true, allow owner-scoped practice drain even if cron flag is OFF. */
  force?: boolean;
}): Promise<{ processed: number; sent: number; skipped: number; failed: number }> {
  void isSmsSendingEnabled();
  void opts?.force;

  const limit = Math.min(Math.max(opts?.limit ?? 20, 1), 50);
  const now = new Date();
  const allow =
    opts?.ownerAllowed ?? ((ownerId: string) => ownerAllowedForTransactionalSms(ownerId));

  await recoverStaleClaims(opts?.ownerId);

  const due = await prisma.smsAutomationOutbox.findMany({
    where: {
      status: "PENDING",
      practiceMode: true,
      ...(opts?.ownerId ? { ownerId: opts.ownerId } : {}),
      ...(opts?.onlyOutboxId ? { id: opts.onlyOutboxId } : {}),
      OR: [{ scheduledFor: null }, { scheduledFor: { lte: now } }],
    },
    orderBy: [{ scheduledFor: "asc" }, { createdAt: "asc" }],
    take: opts?.onlyOutboxId ? 1 : limit * 3,
    select: { id: true, ownerId: true },
  });

  let processed = 0;
  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const candidate of due) {
    if (processed >= limit) break;
    if (!(await allow(candidate.ownerId))) continue;

    const claimToken = randomUUID();
    const claimed = await prisma.smsAutomationOutbox.updateMany({
      where: { id: candidate.id, status: "PENDING" },
      data: {
        status: "PROCESSING",
        claimToken,
        claimedAt: new Date(),
        attemptCount: { increment: 1 },
      },
    });
    if (claimed.count !== 1) continue;
    processed += 1;

    const row = await prisma.smsAutomationOutbox.findFirst({
      where: { id: candidate.id, status: "PROCESSING", claimToken },
    });
    if (!row) continue;

    try {
      const result = await processOne(row);
      if (result === "sent") sent += 1;
      else if (result === "skipped") skipped += 1;
      else failed += 1;
    } catch (err) {
      console.error("[sms-tx] process failed", row.id, err);
      // Reconcile: if a practice message already exists, mark SENT instead of FAILED.
      const existingMsg = await prisma.smsMessage.findFirst({
        where: { ownerId: row.ownerId, idempotencyKey: row.idempotencyKey },
        select: { id: true },
      });
      if (existingMsg) {
        await complete(row.id, claimToken, { status: "SENT", messageId: existingMsg.id });
        sent += 1;
      } else {
        // Temporary DB / send failures stay recoverable via stale-claim recovery.
        await prisma.smsAutomationOutbox.updateMany({
          where: { id: row.id, status: "PROCESSING", claimToken },
          data: {
            status: "PENDING",
            errorMessage: err instanceof Error ? err.message : "process_failed",
            claimToken: null,
            claimedAt: null,
          },
        });
        failed += 1;
      }
    }
  }

  return { processed, sent, skipped, failed };
}

async function processOne(row: {
  id: string;
  ownerId: string;
  orderId: string | null;
  customerId: string | null;
  automationKey: SmsAutomationKey;
  idempotencyKey: string;
  claimToken: string | null;
  payload: unknown;
}): Promise<"sent" | "skipped" | "failed"> {
  const claimToken = row.claimToken!;
  const payload = payloadOf(row.payload);
  const practiceTest = isPracticeTestPayload(payload);

  // Reconcile existing practice message before mutating outbox further.
  const existingMsgEarly = await prisma.smsMessage.findFirst({
    where: { ownerId: row.ownerId, idempotencyKey: row.idempotencyKey },
    select: { id: true },
  });
  if (existingMsgEarly) {
    await complete(row.id, claimToken, { status: "SENT", messageId: existingMsgEarly.id });
    return "sent";
  }

  if (!practiceTest) {
    const settingOn = await prisma.smsAutomationSetting.findUnique({
      where: {
        ownerId_automationKey: {
          ownerId: row.ownerId,
          automationKey: row.automationKey,
        },
      },
      select: { enabled: true },
    });
    if (!settingOn?.enabled) {
      await complete(row.id, claimToken, { status: "CANCELLED", skipReason: "disabled" });
      return "skipped";
    }
  }

  if (!row.orderId) {
    await complete(row.id, claimToken, { status: "SKIPPED", skipReason: "missing_order" });
    return "skipped";
  }

  if (row.automationKey === "pickup_reminder" && !practiceTest) {
    const expectedIso =
      typeof payload.collectionAtIso === "string" ? payload.collectionAtIso : undefined;
    const gate = await orderStillEligibleForReminder(row.orderId, row.ownerId, expectedIso);
    if (!gate.ok) {
      await complete(row.id, claimToken, { status: "SKIPPED", skipReason: gate.reason });
      return "skipped";
    }
  }

  const order = await prisma.order.findFirst({
    where: { id: row.orderId, ownerId: row.ownerId },
    include: {
      stand: { select: { name: true, timezone: true } },
      owner: { select: { businessName: true } },
    },
  });
  if (!order) {
    await complete(row.id, claimToken, { status: "SKIPPED", skipReason: "order_not_found" });
    return "skipped";
  }

  // Practice tests never create/link customers — only use an existing customerId.
  const customerId = practiceTest
    ? row.customerId
    : row.customerId ||
      (await resolveCustomerForOrder({
        id: order.id,
        ownerId: order.ownerId,
        customerId: order.customerId,
        receiptEmail: order.receiptEmail,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
      }));
  if (!customerId) {
    await complete(row.id, claimToken, { status: "SKIPPED", skipReason: "no_customer" });
    return "skipped";
  }

  const customer = await getOwnerCustomer(row.ownerId, customerId);
  if (!customer) {
    await complete(row.id, claimToken, { status: "SKIPPED", skipReason: "customer_not_found" });
    return "skipped";
  }

  const phoneSource = {
    ...customer,
    phone: customer.phone || order.customerPhone,
  };
  const consent = assertCanSendSms(phoneSource, "TRANSACTIONAL");
  if (!consent.ok) {
    await complete(row.id, claimToken, { status: "SKIPPED", skipReason: consent.reason });
    return "skipped";
  }

  if (await isPeerPlatformSuppressed(consent.toE164)) {
    await complete(row.id, claimToken, {
      status: "SKIPPED",
      skipReason: "platform_suppressed",
    });
    return "skipped";
  }

  const paymentAmountCents =
    typeof payload.paymentAmountCents === "number" ? payload.paymentAmountCents : undefined;

  const vars = buildTransactionalSmsVars(
    {
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      currency: order.currency,
      totalCents: order.totalCents,
      refundedCents: order.refundedCents,
      collectionAt: order.collectionAt,
      collectionNote: order.collectionNote,
      handoverMode: order.handoverMode,
      deliveryAddressLine1: order.deliveryAddressLine1,
      deliverySuburb: order.deliverySuburb,
      deliveryPostcode: order.deliveryPostcode,
      trackingNumber: order.trackingNumber,
      trackingUrl: order.trackingUrl,
      shippingCarrier: order.shippingCarrier,
      standName: order.stand.name,
      businessName: order.owner.businessName,
      timezone: order.stand.timezone,
      customerFirstName: customerFirstName(customer.name),
    },
    { paymentAmountCents },
  );

  const templateId = automationTemplateId(row.automationKey);
  const body = renderTransactionalSmsTemplate(templateId, vars);
  const isPro = await ownerIdHasProAccess(row.ownerId);

  const result = await sendOwnerSmsDryRun({
    ownerId: row.ownerId,
    customerId,
    body,
    purpose: "TRANSACTIONAL",
    businessName: vars.businessName,
    idempotencyKey: row.idempotencyKey,
    isPro,
  });

  if (!result.ok) {
    // Reconcile again — concurrent dry-run may have written the message.
    const raced = await prisma.smsMessage.findFirst({
      where: { ownerId: row.ownerId, idempotencyKey: row.idempotencyKey },
      select: { id: true },
    });
    if (raced) {
      await complete(row.id, claimToken, { status: "SENT", messageId: raced.id });
      return "sent";
    }
    const skip =
      result.reason === "opted_out" ||
      result.reason === "missing_phone" ||
      result.reason === "no_marketing_consent";
    await complete(row.id, claimToken, {
      status: skip ? "SKIPPED" : "FAILED",
      skipReason: skip ? result.reason : undefined,
      errorMessage: result.reason,
    });
    return skip ? "skipped" : "failed";
  }

  await complete(row.id, claimToken, { status: "SENT", messageId: result.messageId });
  return "sent";
}

async function complete(
  id: string,
  claimToken: string,
  data: {
    status: "SENT" | "SKIPPED" | "FAILED" | "CANCELLED";
    skipReason?: string;
    errorMessage?: string;
    messageId?: string;
  },
) {
  // Only the owning claim may finish — protects cancel vs stale-worker races.
  await prisma.smsAutomationOutbox.updateMany({
    where: { id, status: "PROCESSING", claimToken },
    data: { ...data, claimToken: null },
  });
}

/** Process exactly one outbox row (practice-test isolation). */
export async function processSingleTransactionalOutbox(
  ownerId: string,
  outboxId: string,
): Promise<{ processed: number; sent: number; skipped: number; failed: number }> {
  return processTransactionalSmsOutbox({
    ownerId,
    onlyOutboxId: outboxId,
    limit: 1,
    force: true,
  });
}
