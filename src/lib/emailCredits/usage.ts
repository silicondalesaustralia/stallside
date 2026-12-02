import { prisma } from '@/lib/prisma'
import { dailyEmailCap } from './packs'
import { EmailCreditsExhaustedError, loadEmailCreditSummary } from './ledger'

export class EmailDailyCapError extends Error {
  constructor(readonly cap: number, readonly sentToday: number, readonly requested: number) {
    super(
      `Daily sending limit reached: ${sentToday} of ${cap} campaign emails sent today. Try again tomorrow or upgrade.`,
    )
    this.name = 'EmailDailyCapError'
  }
}

export function startOfUtcDay(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
}

/** Campaign emails already sent today (UTC) across all of the owner's campaigns. */
export function countSentToday(ownerId: string, now = new Date()): Promise<number> {
  return prisma.campaignRecipient.count({
    where: { campaign: { ownerId }, status: 'SENT', sentAt: { gte: startOfUtcDay(now) } },
  })
}

/** Throws EmailDailyCapError or EmailCreditsExhaustedError when `recipientCount` more emails can't go out. */
export async function assertCanSendEmails(ownerId: string, isPro: boolean, recipientCount: number): Promise<void> {
  if (recipientCount <= 0) return
  const cap = dailyEmailCap(isPro)
  const [sentToday, summary] = await Promise.all([countSentToday(ownerId), loadEmailCreditSummary(ownerId, isPro)])
  if (sentToday + recipientCount > cap) throw new EmailDailyCapError(cap, sentToday, recipientCount)
  if (summary.available < recipientCount) throw new EmailCreditsExhaustedError(recipientCount, summary.available)
}
