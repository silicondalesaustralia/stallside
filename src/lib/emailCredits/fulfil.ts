import type Stripe from 'stripe'
import { isBillingCurrency } from '@/lib/saas-pricing'
import { getStripe } from '@/lib/stripe'
import { grantEmailCreditPack } from './ledger'
import { findEmailCreditPack } from './packs'

export const EMAIL_CREDITS_PURPOSE = 'email_credits'

export type EmailCreditMetadata = { purpose: string; ownerId: string; packId: string }

export function emailCreditMetadata(ownerId: string, packId: string): EmailCreditMetadata {
  return { purpose: EMAIL_CREDITS_PURPOSE, ownerId, packId }
}

/** Adds the pack for a succeeded PaymentIntent. Safe to call from both the webhook and the return page. */
export async function fulfilEmailCreditPayment(
  intent: Stripe.PaymentIntent,
  expectedOwnerId?: string,
): Promise<boolean> {
  const meta = intent.metadata ?? {}
  if (meta.purpose !== EMAIL_CREDITS_PURPOSE || intent.status !== 'succeeded') return false
  const pack = findEmailCreditPack(meta.packId)
  const ownerId = meta.ownerId?.trim()
  if (!pack || !ownerId) {
    console.error('[emailCredits] payment missing pack/owner metadata', intent.id)
    return false
  }
  if (expectedOwnerId && expectedOwnerId !== ownerId) return false
  const currency = intent.currency.toUpperCase()
  const expected = isBillingCurrency(currency) ? pack.prices[currency] : null
  if (expected === null || intent.amount_received < expected) {
    console.error('[emailCredits] payment below pack price', { id: intent.id, amount: intent.amount_received, currency })
    return false
  }
  await grantEmailCreditPack({
    ownerId,
    pack,
    paymentIntentId: intent.id,
    amountCents: intent.amount_received,
    currency: intent.currency,
  })
  return true
}

/** Platform webhook events for email credit packs. True when the event was an email credit purchase. */
export async function handleEmailCreditWebhook(event: Stripe.Event): Promise<boolean> {
  if (event.account) return false
  if (event.type === 'payment_intent.succeeded') {
    const intent = event.data.object
    if (intent.metadata?.purpose !== EMAIL_CREDITS_PURPOSE) return false
    await fulfilEmailCreditPayment(intent)
    return true
  }
  if (event.type !== 'checkout.session.completed' && event.type !== 'checkout.session.async_payment_succeeded') {
    return false
  }
  const session = event.data.object
  if (session.metadata?.purpose !== EMAIL_CREDITS_PURPOSE) return false
  const intentId = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id
  if (intentId && session.payment_status === 'paid') {
    await fulfilEmailCreditPayment(await getStripe().paymentIntents.retrieve(intentId))
  }
  return true
}
