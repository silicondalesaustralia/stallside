import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { LedgerDb } from "./ledger";

export type WebhookClaim =
  | { kind: "claimed"; eventId: string }
  | { kind: "duplicate" }
  | { kind: "retry"; eventId: string };

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002"
  );
}

/**
 * Claim a webhook event for processing.
 * - New row → claimed (pending)
 * - Unique conflict + completed → duplicate
 * - Unique conflict + pending/failed → retryable (recoverable)
 * Non-unique DB errors propagate (do not treat as duplicate).
 */
export async function claimSmsWebhookEvent(
  input: {
    providerMessageSid: string;
    eventKind: string;
    accountSid?: string | null;
    toE164?: string | null;
    fromE164?: string | null;
    optOutType?: string | null;
  },
  db: LedgerDb = prisma,
): Promise<WebhookClaim> {
  try {
    const row = await db.smsWebhookEvent.create({
      data: {
        providerMessageSid: input.providerMessageSid,
        eventKind: input.eventKind,
        accountSid: input.accountSid ?? undefined,
        toE164: input.toE164 ?? undefined,
        fromE164: input.fromE164 ?? undefined,
        optOutType: input.optOutType ?? undefined,
        processingStatus: "pending",
        processed: false,
      },
      select: { id: true },
    });
    return { kind: "claimed", eventId: row.id };
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    const existing = await db.smsWebhookEvent.findUnique({
      where: {
        providerMessageSid_eventKind: {
          providerMessageSid: input.providerMessageSid,
          eventKind: input.eventKind,
        },
      },
      select: { id: true, processingStatus: true },
    });
    if (!existing) throw err;
    if (existing.processingStatus === "completed") {
      return { kind: "duplicate" };
    }
    return { kind: "retry", eventId: existing.id };
  }
}

export async function completeSmsWebhookEvent(
  eventId: string,
  db: LedgerDb = prisma,
): Promise<void> {
  await db.smsWebhookEvent.update({
    where: { id: eventId },
    data: {
      processingStatus: "completed",
      processed: true,
      lastError: null,
    },
  });
}

export async function failSmsWebhookEvent(
  eventId: string,
  error: string,
  db: LedgerDb = prisma,
): Promise<void> {
  await db.smsWebhookEvent.update({
    where: { id: eventId },
    data: {
      processingStatus: "failed",
      processed: false,
      lastError: error.slice(0, 500),
    },
  });
}
