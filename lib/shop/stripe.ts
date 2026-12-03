import { SITE_URL } from '@/lib/site'
import { displayTitle } from './commerce'
import type { Order } from './orders'

// Card payments through Stripe Checkout, the page Stripe hosts. Talks to the
// Stripe API with fetch, so there is no Stripe package to keep up to date.
// Server only: it reads STRIPE_SECRET_KEY.
//
// The money goes to whichever Stripe account the key belongs to. That must be
// the gallery's own account (Brian's), so payouts land in its bank account;
// see "Taking card payments" in docs/SHOP.md.

const API = 'https://api.stripe.com/v1'

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET)
}

// Stripe takes form encoded bodies with bracketed keys for nesting.
function encode(params: Record<string, string | number | undefined>): string {
  const body = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined) body.append(k, String(v))
  return body.toString()
}

export interface CheckoutSession {
  id: string
  url: string
}

// A Checkout Session for a saved order. Prices come from the saved order
// lines, which charlie_place_order priced from the database, never from the
// browser. The session lasts 30 minutes (Stripe's minimum); if it expires
// unpaid the webhook cancels the order and the stock goes back on sale.
export async function createCheckoutSession(
  order: Order & { access_token: string },
  opts: { channel: string },
): Promise<CheckoutSession> {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) throw new Error('STRIPE_SECRET_KEY is not set')

  const params: Record<string, string | number | undefined> = {
    mode: 'payment',
    client_reference_id: order.id,
    customer_email: order.customer_email,
    success_url: `${SITE_URL}/shop/order/${encodeURIComponent(order.order_number)}?t=${order.access_token}`,
    cancel_url: `${SITE_URL}/shop/order/${encodeURIComponent(order.order_number)}?t=${order.access_token}&cancelled=1`,
    expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
    locale: 'en-GB',
    'metadata[order_id]': order.id,
    'metadata[order_number]': order.order_number,
    'metadata[channel]': opts.channel,
    'payment_intent_data[description]': `Charlie Rogers order ${order.order_number}`,
    'payment_intent_data[metadata][order_number]': order.order_number,
    'payment_intent_data[metadata][channel]': opts.channel,
  }

  order.items.forEach((item, i) => {
    params[`line_items[${i}][quantity]`] = item.quantity
    params[`line_items[${i}][price_data][currency]`] = 'gbp'
    params[`line_items[${i}][price_data][unit_amount]`] = item.unit_price_pence
    params[`line_items[${i}][price_data][product_data][name]`] = displayTitle(item.product_title, item.option_name)
  })
  if (order.postage_pence && order.postage_pence > 0) {
    const i = order.items.length
    params[`line_items[${i}][quantity]`] = 1
    params[`line_items[${i}][price_data][currency]`] = 'gbp'
    params[`line_items[${i}][price_data][unit_amount]`] = order.postage_pence
    params[`line_items[${i}][price_data][product_data][name]`] = 'UK postage'
  }

  const res = await fetch(`${API}/checkout/sessions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      // A retry of the same order can never open a second session.
      'Idempotency-Key': `checkout-${order.id}`,
    },
    body: encode(params),
  })
  const json = (await res.json().catch(() => ({}))) as { id?: string; url?: string; error?: { message?: string } }
  if (!res.ok || !json.id || !json.url) {
    throw new Error(`Stripe refused the checkout session (${res.status}): ${json.error?.message ?? 'no detail'}`)
  }
  return { id: json.id, url: json.url }
}

// Close a Checkout page so it can no longer take money. Used when the
// customer comes back without paying, before their order is cancelled.
// Resolves true when the page is closed (or already was), false when Stripe
// says it was paid after all, in which case the order must not be cancelled.
export async function expireCheckoutSession(sessionId: string): Promise<boolean> {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return false
  const res = await fetch(`${API}/checkout/sessions/${sessionId}/expire`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}` },
  })
  if (res.ok) return true
  // Not open any more. Look at it to see whether it was paid or already expired.
  const look = await fetch(`${API}/checkout/sessions/${sessionId}`, { headers: { Authorization: `Bearer ${key}` } })
  const json = (await look.json().catch(() => ({}))) as { status?: string }
  return json.status === 'expired'
}
