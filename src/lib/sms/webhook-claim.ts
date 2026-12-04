import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { LedgerDb } from "./ledger";

export type WebhookClaim =
  | { kind: "claimed"; eventId: string }
  | { kind: "duplicate" }
  | { kind: "busy" };

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

/**
 * Claim exclusive ownership of a webhook event.
 *
 * States: pending → processing → completed | failed
 * - New row created as `processing` (this handler owns it).
 * - Unique conflict + completed → duplicate (never reverts to failed).
 * - Unique conflict + processing → busy (another handler owns it).
 * - Unique conflict + pending/failed → CAS to `processing`; 0 rows → busy.
 * Failed stays recoverable; completed never becomes failed.
 *
 * Twilio retry + recovery: non-2xx / 503 responses cause Twilio to retry.
 * Failed events remain reclaimable on retry; completed events are no-ops.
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
        processingStatus: "processing",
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
    if (existing.processingStatus === "processing") {
      return { kind: "busy" };
    }

    // pending | failed → exclusive CAS into processing
    const taken = await db.$queryRaw<Array<{ id: string }>>`
      UPDATE "SmsWebhookEvent"
      SET "processingStatus" = 'processing',
          "processed" = false,
          "lastError" = NULL,
          "updatedAt" = CURRENT_TIMESTAMP
      WHERE id = ${existing.id}
        AND "processingStatus" IN ('pending', 'failed')
      RETURNING id`;

    if (!taken.length) {
      return { kind: "busy" };
    }
    return { kind: "claimed", eventId: existing.id };
  }
}

/** Mark completed — never called from fail path on already-completed rows. */
export async function completeSmsWebhookEvent(
  eventId: string,
  db: LedgerDb = prisma,
): Promise<void> {
  await db.$executeRaw`
    UPDATE "SmsWebhookEvent"
    SET "processingStatus" = 'completed',
        "processed" = true,
        "lastError" = NULL,
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE id = ${eventId}
      AND "processingStatus" = 'processing'`;
}

/**
 * Mark failed only from `processing`. Completed is never reverted.
 * Failed remains recoverable for Twilio retries.
 */
export async function failSmsWebhookEvent(
  eventId: string,
  error: string,
  db: LedgerDb = prisma,
): Promise<void> {
  await db.$executeRaw`
    UPDATE "SmsWebhookEvent"
    SET "processingStatus" = 'failed',
        "processed" = false,
        "lastError" = ${error.slice(0, 500)},
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE id = ${eventId}
      AND "processingStatus" = 'processing'`;
}
