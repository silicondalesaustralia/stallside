import assert from 'node:assert/strict'
import test from 'node:test'
import {
  EMAIL_CREDIT_PACKS,
  FREE_DAILY_CAP,
  FREE_MONTHLY_EMAILS,
  PRO_DAILY_CAP,
  PRO_MONTHLY_EMAILS,
  creditCurrency,
  dailyEmailCap,
  emailCreditPackName,
  emailCreditPeriodKey,
  findEmailCreditPack,
  formatEmailPackPrice,
  monthlyEmailAllowance,
} from './packs'

test('plan allowances and caps', () => {
  assert.equal(FREE_MONTHLY_EMAILS, 25)
  assert.equal(PRO_MONTHLY_EMAILS, 1000)
  assert.equal(monthlyEmailAllowance(false), 25)
  assert.equal(monthlyEmailAllowance(true), 1000)
  assert.equal(FREE_DAILY_CAP, 25)
  assert.equal(PRO_DAILY_CAP, 200)
  assert.equal(dailyEmailCap(true), 200)
})

test('pack lookup, names and prices', () => {
  assert.deepEqual(EMAIL_CREDIT_PACKS.map((p) => p.credits), [500, 2000, 5000])
  const pack = findEmailCreditPack('email_2000')
  assert.ok(pack)
  assert.equal(emailCreditPackName(pack), '2,000 emails')
  assert.equal(formatEmailPackPrice(pack, 'AUD'), 'A$15')
  assert.equal(formatEmailPackPrice(pack, 'USD'), 'US$11')
  assert.equal(formatEmailPackPrice(pack, 'GBP'), '£9')
  assert.equal(formatEmailPackPrice(pack, 'EUR'), '€11')
  assert.equal(findEmailCreditPack('nope'), null)
})

test('credit currency falls back to AUD', () => {
  assert.equal(creditCurrency('usd'), 'USD')
  assert.equal(creditCurrency('NZD'), 'AUD')
  assert.equal(creditCurrency(null), 'AUD')
})

test('period key uses Adelaide time', () => {
  // Adelaide is UTC+10:30 in November: 31 Oct 14:00 UTC is already 1 Nov there.
  assert.equal(emailCreditPeriodKey(new Date('2026-10-31T14:00:00Z')), '2026-11')
  assert.equal(emailCreditPeriodKey(new Date('2026-10-31T13:00:00Z')), '2026-10')
})
