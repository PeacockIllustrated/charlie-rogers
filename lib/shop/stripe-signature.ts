import { createHmac, timingSafeEqual } from 'node:crypto'

// Checks the Stripe-Signature header on a webhook, by hand, so the site needs
// no Stripe package. Stripe's scheme: the header carries a timestamp t and one
// or more v1 signatures; each v1 is the hex HMAC-SHA256 of "t.<raw body>"
// keyed with the endpoint's whsec_ secret. Unknown entries are ignored, as
// Stripe asks. A timestamp more than five minutes off is refused, so a
// captured request cannot be replayed later.
//
// Pure apart from the clock, which is passed in for the tests.

export const SIGNATURE_TOLERANCE_SECONDS = 300

export function signPayload(payload: string, secret: string, timestamp: number): string {
  return createHmac('sha256', secret).update(`${timestamp}.${payload}`, 'utf8').digest('hex')
}

export function verifyStripeSignature(
  payload: string,
  header: string | null,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): boolean {
  if (!header || !secret) return false
  let timestamp: number | null = null
  const signatures: string[] = []
  for (const part of header.split(',')) {
    const i = part.indexOf('=')
    if (i < 0) continue
    const key = part.slice(0, i).trim()
    const value = part.slice(i + 1).trim()
    if (key === 't' && /^\d+$/.test(value)) timestamp = Number(value)
    else if (key === 'v1' && /^[a-f0-9]{64}$/.test(value)) signatures.push(value)
  }
  if (timestamp === null || signatures.length === 0) return false
  if (Math.abs(nowSeconds - timestamp) > SIGNATURE_TOLERANCE_SECONDS) return false

  const expected = Buffer.from(signPayload(payload, secret, timestamp), 'hex')
  return signatures.some((sig) => {
    const given = Buffer.from(sig, 'hex')
    return given.length === expected.length && timingSafeEqual(given, expected)
  })
}
