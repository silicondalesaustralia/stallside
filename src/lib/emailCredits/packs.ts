import { isBillingCurrency, type BillingCurrency } from '../saas-pricing'

/** Monthly emails included per plan; resets monthly. Bought packs never expire. */
export const FREE_MONTHLY_EMAILS = 25
export const PRO_MONTHLY_EMAILS = 1000

/** Max campaign emails sent per UTC day. */
export const FREE_DAILY_CAP = 25
export const PRO_DAILY_CAP = 200

export type EmailCreditPack = {
  id: string
  credits: number
  /** Fixed list prices in cents, matching the owner's Vendl billing currency. */
  prices: Record<BillingCurrency, number>
}

const price = (AUD: number, USD: number, GBP: number, EUR: number) => ({ AUD, USD, GBP, EUR })

/** About 1c per email. */
export const EMAIL_CREDIT_PACKS: readonly EmailCreditPack[] = [
  { id: 'email_500', credits: 500, prices: price(500, 400, 300, 400) },
  { id: 'email_2000', credits: 2000, prices: price(1500, 1100, 900, 1100) },
  { id: 'email_5000', credits: 5000, prices: price(3000, 2200, 1700, 2200) },
]

export function monthlyEmailAllowance(isPro: boolean): number {
  return isPro ? PRO_MONTHLY_EMAILS : FREE_MONTHLY_EMAILS
}

export function dailyEmailCap(isPro: boolean): number {
  return isPro ? PRO_DAILY_CAP : FREE_DAILY_CAP
}

/** Owner's billing currency, falling back to AUD. */
export function creditCurrency(value: string | null | undefined): BillingCurrency {
  const code = (value ?? '').trim().toUpperCase()
  return isBillingCurrency(code) ? code : 'AUD'
}

export function findEmailCreditPack(id: unknown): EmailCreditPack | null {
  return EMAIL_CREDIT_PACKS.find((p) => p.id === id) ?? null
}

export function emailCreditPackName(pack: EmailCreditPack): string {
  return `${pack.credits.toLocaleString('en-AU')} emails`
}

const SYMBOLS: Record<BillingCurrency, string> = { AUD: 'A$', USD: 'US$', GBP: '£', EUR: '€' }

export function formatEmailPackPrice(pack: EmailCreditPack, currency: BillingCurrency): string {
  const cents = pack.prices[currency]
  return `${SYMBOLS[currency]}${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`
}

/** Allowance month, in Adelaide time (YYYY-MM). */
export function emailCreditPeriodKey(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Australia/Adelaide',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now)
  const year = parts.find((p) => p.type === 'year')?.value ?? String(now.getUTCFullYear())
  const month = parts.find((p) => p.type === 'month')?.value ?? String(now.getUTCMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
}
