import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/prisma'
import { emailCreditPeriodKey, monthlyEmailAllowance, type EmailCreditPack } from './packs'

/** Ledger `reason` for rows that draw on the monthly allowance. Anything else is the purchased balance. */
export const ALLOWANCE_REASON = 'allowance'
export const PURCHASED_REASON = 'credits'

export type EmailCreditSummary = {
  /** Monthly allowance for the plan (25 Free, 1000 Pro). */
  allowance: number
  allowanceUsed: number
  allowanceLeft: number
  purchased: number
  available: number
}

export class EmailCreditsExhaustedError extends Error {
  constructor(readonly needed: number, readonly available: number) {
    super(`You need ${needed} email credits but only have ${available}. Buy a pack to keep sending.`)
    this.name = 'EmailCreditsExhaustedError'
  }
}

export type LedgerDb = Prisma.TransactionClient

export async function summaryWithDb(db: LedgerDb, ownerId: string, isPro: boolean): Promise<EmailCreditSummary> {
  const [allowanceRows, creditRows] = await Promise.all([
    db.emailCreditLedger.aggregate({
      where: { ownerId, reason: ALLOWANCE_REASON, periodKey: emailCreditPeriodKey() },
      _sum: { delta: true },
    }),
    db.emailCreditLedger.aggregate({
      where: { ownerId, reason: { not: ALLOWANCE_REASON } },
      _sum: { delta: true },
    }),
  ])
  const allowance = monthlyEmailAllowance(isPro)
  const allowanceUsed = Math.max(0, -(allowanceRows._sum.delta ?? 0))
  const allowanceLeft = Math.max(0, allowance - allowanceUsed)
  const purchased = Math.max(0, creditRows._sum.delta ?? 0)
  return { allowance, allowanceUsed, allowanceLeft, purchased, available: allowanceLeft + purchased }
}

export function loadEmailCreditSummary(ownerId: string, isPro: boolean): Promise<EmailCreditSummary> {
  return summaryWithDb(prisma, ownerId, isPro)
}

export type ConsumeInput = { ownerId: string; isPro: boolean; actionId: string; count: number }

/** Charges allowance first, then bought credits. Same actionId is only ever charged once. */
export async function consumeEmailCredits(input: ConsumeInput): Promise<void> {
  const { ownerId, actionId, count } = input
  if (!Number.isInteger(count) || count <= 0) return
  await prisma.$transaction(async (tx) => {
    // Serialise charges per owner so two sends can't spend the same credits.
    await tx.$queryRaw`SELECT id FROM "Owner" WHERE id = ${ownerId} FOR UPDATE`
    const already = await tx.emailCreditLedger.findFirst({
      where: { ownerId, source: 'consume', actionId },
      select: { id: true },
    })
    if (already) return
    const summary = await summaryWithDb(tx, ownerId, input.isPro)
    if (summary.available < count) throw new EmailCreditsExhaustedError(count, summary.available)
    const fromAllowance = Math.min(summary.allowanceLeft, count)
    const fromPurchased = count - fromAllowance
    const rows: Prisma.EmailCreditLedgerCreateManyInput[] = []
    if (fromAllowance > 0) {
      rows.push({
        ownerId, actionId, source: 'consume', reason: ALLOWANCE_REASON,
        delta: -fromAllowance, periodKey: emailCreditPeriodKey(),
      })
    }
    if (fromPurchased > 0) {
      rows.push({ ownerId, actionId, source: 'consume', reason: PURCHASED_REASON, delta: -fromPurchased })
    }
    await tx.emailCreditLedger.createMany({ data: rows })
  })
}

/** Adds a paid pack. Idempotent on the Stripe PaymentIntent id. */
export async function grantEmailCreditPack(input: {
  ownerId: string
  pack: EmailCreditPack
  paymentIntentId: string
  amountCents: number
  currency: string
}): Promise<void> {
  await prisma.emailCreditLedger.createMany({
    data: [{
      ownerId: input.ownerId,
      source: 'purchased',
      reason: 'purchase',
      delta: input.pack.credits,
      actionId: input.paymentIntentId,
      packId: input.pack.id,
      amountCents: input.amountCents,
      currency: input.currency,
    }],
    skipDuplicates: true,
  })
}
