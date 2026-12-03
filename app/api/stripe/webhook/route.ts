import { NextResponse } from 'next/server'
import { verifyStripeSignature } from '@/lib/shop/stripe-signature'
import { cancelUnpaidOrder, fetchOrderById, markOrderPaid } from '@/lib/shop/orders'
import { notifyPaidOrder } from '@/lib/shop/notify'
import { getShopSettings } from '@/lib/shop/settings'
import { createSupabaseServiceClient } from '@/lib/supabase/server'
import { SOURCE_COLUMNS, type SourceRow } from '@/lib/shop/attribution-store'

// Stripe tells the site what happened on its checkout page. Register this URL
// (https://www.charlierogers.art/api/stripe/webhook) in the gallery's Stripe
// account for these events, and put its signing secret in
// STRIPE_WEBHOOK_SECRET:
//
//   checkout.session.completed              paid (cards, Apple Pay, Google Pay)
//   checkout.session.async_payment_succeeded paid later (bank based methods)
//   checkout.session.expired                left unpaid: cancel, return stock
//   checkout.session.async_payment_failed   never paid: cancel, return stock
//
// Every handler is safe to run twice: an order only moves out of 'pending'
// once, and the emails go only with that move. Stripe retries anything that
// does not get a 200, so a database hiccup is answered with a 500.

export const dynamic = 'force-dynamic'

interface SessionEvent {
  type: string
  data: { object: { id: string; client_reference_id?: string | null; payment_status?: string; metadata?: Record<string, string> } }
}

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!secret) return NextResponse.json({ error: 'not configured' }, { status: 503 })

  const payload = await request.text()
  if (!verifyStripeSignature(payload, request.headers.get('stripe-signature'), secret)) {
    return NextResponse.json({ error: 'bad signature' }, { status: 400 })
  }

  let event: SessionEvent
  try {
    event = JSON.parse(payload) as SessionEvent
  } catch {
    return NextResponse.json({ error: 'bad payload' }, { status: 400 })
  }

  const session = event.data?.object
  const orderId = session?.client_reference_id ?? session?.metadata?.order_id
  if (!orderId) return NextResponse.json({ received: true, ignored: 'no order' })

  try {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        // A completed session can still be waiting on a bank transfer; only
        // 'paid' means the money is there.
        if (session.payment_status !== 'paid') break
        const moved = await markOrderPaid(orderId, session.id)
        if (moved) {
          const [order, settings, source] = await Promise.all([fetchOrderById(orderId), getShopSettings(), readSource(orderId)])
          if (order) await notifyPaidOrder(settings.orderNotifyEmail, order, source)
        }
        break
      }
      case 'checkout.session.expired':
      case 'checkout.session.async_payment_failed':
        await cancelUnpaidOrder(orderId)
        break
      default:
        break
    }
  } catch (err) {
    console.error(`[stripe] handling ${event.type} for ${orderId} failed:`, String(err))
    return NextResponse.json({ error: 'try again' }, { status: 500 })
  }

  return NextResponse.json({ received: true })
}

async function readSource(orderId: string) {
  const { data, error } = await createSupabaseServiceClient()
    .from('charlie_orders')
    .select(SOURCE_COLUMNS)
    .eq('id', orderId)
    .maybeSingle()
  if (error || !data) return null
  const row = data as SourceRow
  return { heardAbout: row.heard_about, buyReason: row.buy_reason, channel: row.channel }
}
