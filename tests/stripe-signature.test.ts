// Run with: pnpm test
//
// Covers lib/shop/stripe-signature.ts, the hand-written check that a webhook
// really came from Stripe.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { signPayload, verifyStripeSignature } from '../lib/shop/stripe-signature.ts'

const secret = 'whsec_test_secret'
const body = '{"id":"evt_1","type":"checkout.session.completed"}'
const now = 1796300000

test('a correctly signed webhook is accepted', () => {
  const header = `t=${now},v1=${signPayload(body, secret, now)}`
  assert.equal(verifyStripeSignature(body, header, secret, now), true)
})

test('unknown entries and extra signatures are tolerated', () => {
  const header = `t=${now},v0=abc,v1=${'0'.repeat(64)},v1=${signPayload(body, secret, now)},destination=we_1`
  assert.equal(verifyStripeSignature(body, header, secret, now), true)
})

test('a changed body, wrong secret or old timestamp is refused', () => {
  const header = `t=${now},v1=${signPayload(body, secret, now)}`
  assert.equal(verifyStripeSignature(body + ' ', header, secret, now), false)
  assert.equal(verifyStripeSignature(body, header, 'whsec_other', now), false)
  assert.equal(verifyStripeSignature(body, header, secret, now + 301), false)
})

test('a missing or malformed header is refused', () => {
  assert.equal(verifyStripeSignature(body, null, secret, now), false)
  assert.equal(verifyStripeSignature(body, 'v1=abc', secret, now), false)
  assert.equal(verifyStripeSignature(body, `t=${now}`, secret, now), false)
})
