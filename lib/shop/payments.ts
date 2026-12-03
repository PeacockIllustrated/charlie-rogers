// How an order gets paid for. This is the one place Stripe plugs in.
//
// The checkout saves the order and reserves stock first (charlie_place_order),
// then hands the saved order to a PaymentProvider, which says where to send the
// customer next. Everything before that hand-off is provider agnostic.
//
// The checkout mode, set at /admin/settings (or SHOP_CHECKOUT as a fallback,
// see lib/shop/settings.ts), picks the provider:
//   'closed'           The checkout explains that ordering is not open yet and
//                      takes nothing. The default, so a deploy never starts
//                      taking orders by accident.
//   'manual'           Orders are taken and reserved, and no payment is
//                      collected online. Someone emails the customer to
//                      arrange payment, then marks the order paid in the admin.
//                      Useful for a soft launch, and for reviewing the flow.
//   'stripe'           Orders are saved and reserved as above, then the
//                      customer pays by card on Stripe's own checkout page.
//                      The webhook (app/api/stripe/webhook) marks the order
//                      paid and sends the emails. Needs STRIPE_SECRET_KEY and
//                      STRIPE_WEBHOOK_SECRET; without them this is treated as
//                      closed, with a log line, so a half set up shop never
//                      takes an order it cannot charge for.

import { getShopSettings } from './settings'
import { createCheckoutSession, isStripeConfigured } from './stripe'
import { fetchOrderById, setPaymentReference } from './orders'

export type CheckoutMode = 'closed' | 'manual' | 'stripe'

export interface PlacedOrder {
  id: string
  orderNumber: string
  accessToken: string
  totalPence: number
}

export interface PaymentProvider {
  // Stored on the order as payment_provider.
  id: 'manual' | 'stripe'
  // Called once the order is saved. Returns the URL to send the customer to:
  // the confirmation page for manual, a Stripe Checkout session for Stripe.
  // Throws when payment cannot be started; the checkout then cancels the order.
  startPayment(order: PlacedOrder, context: { channel: string }): Promise<{ redirectTo: string }>
}

export function confirmationPath(order: Pick<PlacedOrder, 'orderNumber' | 'accessToken'>): string {
  return `/shop/order/${encodeURIComponent(order.orderNumber)}?t=${encodeURIComponent(order.accessToken)}`
}

const manualProvider: PaymentProvider = {
  id: 'manual',
  async startPayment(order) {
    return { redirectTo: confirmationPath(order) }
  },
}

const stripeProvider: PaymentProvider = {
  id: 'stripe',
  async startPayment(placed, context) {
    const order = await fetchOrderById(placed.id)
    if (!order) throw new Error(`order ${placed.orderNumber} could not be read back`)
    const session = await createCheckoutSession(order, context)
    await setPaymentReference(order.id, session.id)
    return { redirectTo: session.url }
  },
}

export async function getCheckoutMode(): Promise<CheckoutMode> {
  const { checkoutMode } = await getShopSettings()
  if (checkoutMode === 'manual') return 'manual'
  if (checkoutMode === 'stripe') {
    if (isStripeConfigured()) return 'stripe'
    console.error('[shop] checkout mode is stripe but STRIPE_SECRET_KEY or STRIPE_WEBHOOK_SECRET is not set; checkout is closed.')
  }
  return 'closed'
}

export async function getPaymentProvider(): Promise<PaymentProvider | null> {
  switch (await getCheckoutMode()) {
    case 'manual':
      return manualProvider
    case 'stripe':
      return stripeProvider
    case 'closed':
      return null
  }
}
