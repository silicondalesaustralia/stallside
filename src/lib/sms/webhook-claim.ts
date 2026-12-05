import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { LedgerDb } from "./ledger";

export type WebhookClaim =
  | { kind: "claimed"; eventId: string; claimToken: string }
  | { kind: "duplicate" }
  | { kind: "busy" };

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

/** Encode/decode provider event time held on the claim row (no schema migrate). */
export function holdProviderEventAt(at: Date | null | undefined): string | null {
  if (at == null) return "hold:evt=missing";
  return `hold:evt=${at.toISOString()}`;
}

export function parseHeldProviderEventAt(
  lastError: string | null | undefined,
): Date | null | "missing" {
  if (!lastError) return null;
  const m = /hold:evt=([^|\s]+)/.exec(lastError);
  if (!m) return null;
  if (m[1] === "missing") return "missing";
  const parsed = Date.parse(m[1]!);
  if (!Number.isFinite(parsed)) return "missing";
  return new Date(parsed);
}

function claimTokenFromUpdatedAt(updatedAt: Date): string {
  return updatedAt.toISOString();
}

/**
 * Claim exclusive ownership of a webhook event.
 *
 * States: pending → processing → completed | failed
 * Claim returns a claimToken (row updatedAt). complete/fail require that token so a
 * stale worker cannot finalize after abandoned reclaim handed the event to another owner.
 *
 * Failed stays recoverable; completed never becomes failed.
 */
export async function claimSmsWebhookEvent(
  input: {
    providerMessageSid: string;
    eventKind: string;
    accountSid?: string | null;
    toE164?: string | null;
    fromE164?: string | null;
    optOutType?: string | null;
    /** Genuine provider event time when known; null = explicitly missing. */
    providerEventAt?: Date | null;
  },
  db: LedgerDb = prisma,
): Promise<WebhookClaim> {
  const hold =
    input.providerEventAt !== undefined
      ? holdProviderEventAt(input.providerEventAt)
      : null;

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
        lastError: hold,
      },
      select: { id: true, updatedAt: true },
    });
    return {
      kind: "claimed",
      eventId: row.id,
      claimToken: claimTokenFromUpdatedAt(row.updatedAt),
    };
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;

    const existing = await db.smsWebhookEvent.findUnique({
      where: {
        providerMessageSid_eventKind: {
          providerMessageSid: input.providerMessageSid,
          eventKind: input.eventKind,
        },
      },
      select: { id: true, processingStatus: true, lastError: true },
    });
    if (!existing) throw err;

    if (existing.processingStatus === "completed") {
      return { kind: "duplicate" };
    }
    if (existing.processingStatus === "processing") {
      return { kind: "busy" };
    }

    // Preserve any prior hold:evt= when reclaiming failed/pending.
    const preservedHold =
      hold ??
      (existing.lastError && existing.lastError.includes("hold:evt=")
        ? existing.lastError.split("|")[0]!
        : null);

    const taken = await db.$queryRaw<Array<{ id: string; updatedAt: Date }>>`
      UPDATE "SmsWebhookEvent"
      SET "processingStatus" = 'processing',
          "processed" = false,
          "lastError" = ${preservedHold},
          "updatedAt" = CURRENT_TIMESTAMP
      WHERE id = ${existing.id}
        AND "processingStatus" IN ('pending', 'failed')
      RETURNING id, "updatedAt"`;

    if (!taken.length) {
      return { kind: "busy" };
    }
    return {
      kind: "claimed",
      eventId: existing.id,
      claimToken: claimTokenFromUpdatedAt(taken[0]!.updatedAt),
    };
  }
}

/**
 * Mark completed only for the active claimToken.
 * After abandoned reclaim, the previous worker's token no longer matches.
 */
export async function completeSmsWebhookEvent(
  eventId: string,
  claimToken: string,
  db: LedgerDb = prisma,
): Promise<boolean> {
  const expected = new Date(claimToken);
  if (!Number.isFinite(expected.getTime())) return false;
  const n = await db.$executeRaw`
    UPDATE "SmsWebhookEvent"
    SET "processingStatus" = 'completed',
        "processed" = true,
        "lastError" = NULL,
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE id = ${eventId}
      AND "processingStatus" = 'processing'
      AND "updatedAt" = ${expected}`;
  return Number(n) > 0;
}

/**
 * Mark failed only for the active claimToken. Completed is never reverted.
 */
export async function failSmsWebhookEvent(
  eventId: string,
  claimToken: string,
  error: string,
  db: LedgerDb = prisma,
): Promise<boolean> {
  const expected = new Date(claimToken);
  if (!Number.isFinite(expected.getTime())) return false;
  const n = await db.$executeRaw`
    UPDATE "SmsWebhookEvent"
    SET "processingStatus" = 'failed',
        "processed" = false,
        "lastError" = ${error.slice(0, 500)},
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE id = ${eventId}
      AND "processingStatus" = 'processing'
      AND "updatedAt" = ${expected}`;
  return Number(n) > 0;
}

/** Default stale window for abandoned `processing` claims (VEN-13). */
export const SMS_WEBHOOK_ABANDONED_MS = 5 * 60 * 1000;

/**
 * Reclaim abandoned webhook claims stuck in `processing` (handler died mid-flight).
 * CAS rechecks age at update time so a still-active worker that refreshed updatedAt
 * is not reaped. Previous worker cannot complete afterward (claimToken invalidated).
 * Marks `failed` so cron / Twilio retry can reclaim — works even if Twilio stopped retrying.
 */
export async function recoverAbandonedSmsWebhookClaims(
  input: { olderThanMs?: number; limit?: number } = {},
  db: LedgerDb = prisma,
): Promise<{ reaped: number; eventIds: string[] }> {
  const olderThanMs = input.olderThanMs ?? SMS_WEBHOOK_ABANDONED_MS;
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 200);
  const cutoff = new Date(Date.now() - olderThanMs);

  const stale = await db.smsWebhookEvent.findMany({
    where: {
      processingStatus: "processing",
      updatedAt: { lt: cutoff },
    },
    orderBy: { updatedAt: "asc" },
    take: limit,
    select: { id: true, lastError: true, updatedAt: true },
  });
  if (!stale.length) return { reaped: 0, eventIds: [] };

  const eventIds: string[] = [];
  for (const row of stale) {
    const hold =
      row.lastError && row.lastError.includes("hold:evt=")
        ? row.lastError.split("|")[0]!
        : null;
    const nextError = hold
      ? `${hold}|abandoned_processing_reaped`
      : "abandoned_processing_reaped";

    // Recheck age + status at write time (protect against stale worker still alive).
    const result = await db.$executeRaw`
      UPDATE "SmsWebhookEvent"
      SET "processingStatus" = 'failed',
          "processed" = false,
          "lastError" = ${nextError.slice(0, 500)},
          "updatedAt" = CURRENT_TIMESTAMP
      WHERE id = ${row.id}
        AND "processingStatus" = 'processing'
        AND "updatedAt" < ${cutoff}
        AND "updatedAt" = ${row.updatedAt}`;
    if (Number(result) > 0) eventIds.push(row.id);
  }
  return { reaped: eventIds.length, eventIds };
}
