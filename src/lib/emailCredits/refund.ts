import { prisma } from '@/lib/prisma'
import { ALLOWANCE_REASON, PURCHASED_REASON } from './ledger'

/**
 * Gives back up to `count` (default all) of an action's charge, e.g. emails that failed to send.
 * Purchased credits are refunded first (they never expire), then allowance. Safe to call repeatedly:
 * it never refunds more than was charged. Returns the number of credits returned.
 */
export async function refundEmailCredits(ownerId: string, actionId: string, count?: number): Promise<number> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Owner" WHERE id = ${ownerId} FOR UPDATE`
    const rows = await tx.emailCreditLedger.findMany({
      where: { ownerId, actionId, source: { in: ['consume', 'refund'] } },
    })
    let remaining = count ?? Number.POSITIVE_INFINITY
    let refunded = 0
    for (const reason of [PURCHASED_REASON, ALLOWANCE_REASON]) {
      const consumed = rows.find((r) => r.source === 'consume' && r.reason === reason)
      if (!consumed || remaining <= 0) continue
      const prior = rows.find((r) => r.source === 'refund' && r.reason === reason)
      const refundable = -consumed.delta - (prior?.delta ?? 0)
      const give = Math.min(refundable, remaining)
      if (give <= 0) continue
      if (prior) {
        await tx.emailCreditLedger.update({ where: { id: prior.id }, data: { delta: { increment: give } } })
      } else {
        await tx.emailCreditLedger.create({
          data: { ownerId, actionId, source: 'refund', reason, delta: give, periodKey: consumed.periodKey },
        })
      }
      remaining -= give
      refunded += give
    }
    return refunded
  })
}
