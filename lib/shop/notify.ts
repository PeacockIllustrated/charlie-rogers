import type { CheckoutDetails } from './checkout-input'
import type { EnquiryDetails } from './enquiry-input'
import { displayTitle, type Quote } from './commerce'
import { renderEmailHtml, renderEmailText } from './email-layout'
import { customerReceiptEmail, shopEnquiryEmail, shopOrderEmail, testEmail, type Built, type EmailCustomer, type EmailOrder, type EmailSource } from './email-content'
import { CHANNEL_LABELS, HEARD_ABOUT_LABELS, type Channel, type HeardAbout } from './attribution'
import type { Order } from './orders'
import { confirmationPath, type PlacedOrder } from './payments'
import { SITE_URL } from '@/lib/site'

// How this deployment sends email. Two ways are supported:
//
// - Make: the "client sites · send email" scenario in OneDesign's Make
//   account, which already sends for other client sites. The site posts to its
//   webhook with a client name and key; the scenario's Charlie route checks the
//   key, sets the from address and sends. Needs MAKE_EMAIL_WEBHOOK_URL and
//   MAKE_EMAIL_KEY.
// - Resend: needs RESEND_API_KEY and SHOP_EMAIL_FROM.
//
// Make is used when both its values are set. Without either pair every email
// below is skipped, which used to happen silently: an enquiry was saved and
// nobody was told (Tom's test enquiry, 13 November 2026). Now each skip is
// logged, and the admin dashboard and Settings say so in plain words.
type Transport = 'make' | 'resend'

function transport(): Transport | null {
  if (process.env.MAKE_EMAIL_WEBHOOK_URL && process.env.MAKE_EMAIL_KEY) return 'make'
  if (process.env.RESEND_API_KEY && process.env.SHOP_EMAIL_FROM) return 'resend'
  return null
}

export function emailSetup(): { ok: boolean; missing: string[]; via: Transport | null } {
  const via = transport()
  if (via) return { ok: true, missing: [], via }
  const make = ['MAKE_EMAIL_WEBHOOK_URL', 'MAKE_EMAIL_KEY'].filter((k) => !process.env[k])
  return { ok: false, missing: make, via: null }
}

interface Mail {
  to: string
  replyTo?: string | null
  email: Built
}

// Send one email by whichever transport is set up. Resolves to null when it
// was accepted, or a short reason when it was not. Never throws.
async function deliver(mail: Mail): Promise<string | null> {
  const via = transport()
  if (!via) return 'email is not set up'
  const html = renderEmailHtml(mail.email.doc)
  const { subject } = mail.email
  try {
    const res =
      via === 'make'
        ? await fetch(process.env.MAKE_EMAIL_WEBHOOK_URL as string, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              client: 'charlie',
              key: process.env.MAKE_EMAIL_KEY,
              to: mail.to,
              subject,
              html,
              replyTo: mail.replyTo ?? '',
            }),
          })
        : await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              from: process.env.SHOP_EMAIL_FROM,
              to: mail.to,
              subject,
              html,
              text: renderEmailText(mail.email.doc),
              ...(mail.replyTo ? { reply_to: mail.replyTo } : {}),
            }),
          })
    if (res.ok) return null
    const body = await res.text().catch(() => '')
    return `${via === 'make' ? 'Make' : 'Resend'} refused it (${res.status}). ${body.slice(0, 300)}`
  } catch (err) {
    return `Could not reach ${via === 'make' ? 'Make' : 'Resend'}: ${String(err)}`
  }
}

async function send(mail: Mail, what: string): Promise<void> {
  const failed = await deliver(mail)
  if (failed) console.error(`[shop] ${what} failed: ${failed}`)
}

function skipped(what: string, to: string | null): boolean {
  const { ok, missing } = emailSetup()
  if (!ok) {
    console.warn(`[shop] ${what} not emailed: ${missing.join(' and ')} (or RESEND_API_KEY and SHOP_EMAIL_FROM) not set in the hosting environment`)
    return true
  }
  if (!to) {
    console.warn(`[shop] ${what} not emailed: no "Send new orders and enquiries to" address in Admin > Settings`)
    return true
  }
  return false
}

// A test message from Admin > Settings, so whoever runs the shop can see that
// email works before a customer relies on it. Returns what the sender said.
export async function sendTestEmail(to: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  const { ok, missing } = emailSetup()
  if (!ok) return { ok: false, reason: `${missing.join(' and ')} not set in the hosting environment (Vercel).` }
  const failed = await deliver({ to, email: testEmail() })
  return failed ? { ok: false, reason: failed } : { ok: true }
}

function emailOrder(order: PlacedOrder, quote: Quote): EmailOrder {
  return {
    orderNumber: order.orderNumber,
    lines: quote.lines.map((l) => ({
      label: `${l.quantity} x ${displayTitle(l.title, l.optionName)}`,
      pence: l.lineTotalPence,
    })),
    subtotalPence: quote.subtotalPence,
    postagePence: quote.postagePence,
    totalPence: order.totalPence,
  }
}

function emailCustomer(details: CheckoutDetails): EmailCustomer {
  const a = details.address
  return {
    name: details.name,
    email: details.email,
    phone: details.phone ?? null,
    address: [a.line1, a.line2, a.town, a.county, a.postcode].filter((l): l is string => Boolean(l)),
    notes: details.notes ?? null,
  }
}

// Tell the shop a new order has come in. Without it a manual order would sit
// in the admin with nobody knowing to look.
//
// Best effort and optional: without email set up (see emailSetup), or a
// notification address at /admin/settings, this does nothing. A failed send is
// logged and never fails the order, which is already saved by the time this
// runs. Reply-to is the customer.
// The "how they found us" lines for the shop's emails.
export function emailSource(source: { heardAbout: HeardAbout | null; buyReason: string | null; channel: Channel | null } | null): EmailSource | null {
  if (!source) return null
  return {
    said: source.heardAbout ? HEARD_ABOUT_LABELS[source.heardAbout] : null,
    tracked: source.channel && source.channel !== 'direct' ? CHANNEL_LABELS[source.channel] : null,
    reason: source.buyReason,
  }
}

export async function notifyShopOfOrder(
  to: string | null,
  order: PlacedOrder,
  details: CheckoutDetails,
  quote: Quote,
  source: { heardAbout: HeardAbout | null; buyReason: string | null; channel: Channel | null } | null = null,
): Promise<void> {
  if (skipped(`order ${order.orderNumber}`, to) || !to) return
  await send(
    {
      to,
      replyTo: details.email,
      email: shopOrderEmail(emailOrder(order, quote), emailCustomer(details), `${SITE_URL}/admin/orders`, { source: emailSource(source) }),
    },
    `order notification for ${order.orderNumber}`,
  )
}

// Tell the admins someone has asked about a product. Same rules as the order
// email: optional, best effort, and never fails the enquiry, which is already
// saved and waiting at /admin/enquiries. Reply-to is the customer, so
// answering the email answers them.
export async function notifyShopOfEnquiry(
  to: string | null,
  enquiry: { productTitle: string; productSlug: string; adminUrl: string | null },
  details: EnquiryDetails,
  source: { heardAbout: HeardAbout | null; buyReason: string | null; channel: Channel | null } | null = null,
): Promise<void> {
  if (skipped(`enquiry about ${enquiry.productSlug}`, to) || !to) return
  await send(
    {
      to,
      replyTo: details.email,
      email: shopEnquiryEmail(
        { productTitle: enquiry.productTitle, message: details.message, name: details.name, email: details.email, phone: details.phone ?? null },
        enquiry.adminUrl ?? `${SITE_URL}/admin/enquiries`,
        emailSource(source),
      ),
    },
    `enquiry notification for ${enquiry.productSlug}`,
  )
}

// The customer's receipt for an order taken without online payment. Until
// Stripe is added this is how they learn the order arrived and what happens
// next. Same rules as the shop's own email: optional, best effort, never fails
// the order. Reply-to is the shop's notification address, so a reply reaches
// a person; without one there is nobody to reply to, so nothing is sent and
// the confirmation page carries the message alone.
export async function notifyCustomerOfOrder(
  shopEmail: string | null,
  order: PlacedOrder,
  details: CheckoutDetails,
  quote: Quote,
): Promise<void> {
  if (skipped(`customer receipt for ${order.orderNumber}`, shopEmail)) return
  await send(
    {
      to: details.email,
      replyTo: shopEmail,
      email: customerReceiptEmail(emailOrder(order, quote), emailCustomer(details), `${SITE_URL}${confirmationPath(order)}`),
    },
    `customer receipt for ${order.orderNumber}`,
  )
}

// A card payment has arrived (the Stripe webhook). Tell the shop to post it,
// and send the customer their receipt saying the money is in. Built from the
// saved order, since the basket that made it is long gone by now.
export async function notifyPaidOrder(
  shopEmail: string | null,
  order: Order & { access_token: string },
  source: { heardAbout: HeardAbout | null; buyReason: string | null; channel: Channel | null } | null,
): Promise<void> {
  const a = order.shipping_address
  const built: EmailOrder = {
    orderNumber: order.order_number,
    lines: order.items.map((i) => ({
      label: `${i.quantity} x ${displayTitle(i.product_title, i.option_name)}`,
      pence: i.line_total_pence,
    })),
    subtotalPence: order.subtotal_pence,
    postagePence: order.postage_pence,
    totalPence: order.total_pence,
  }
  const customer: EmailCustomer = {
    name: order.customer_name,
    email: order.customer_email,
    phone: order.customer_phone,
    address: [a.line1, a.line2, a.town, a.county, a.postcode].filter((l): l is string => Boolean(l)),
    notes: order.notes,
  }
  const orderUrl = `${SITE_URL}${confirmationPath({ orderNumber: order.order_number, accessToken: order.access_token })}`
  const jobs: Promise<void>[] = []
  if (!skipped(`paid order ${order.order_number}`, shopEmail) && shopEmail) {
    jobs.push(
      send(
        {
          to: shopEmail,
          replyTo: order.customer_email,
          email: shopOrderEmail(built, customer, `${SITE_URL}/admin/orders`, { source: emailSource(source), paid: true }),
        },
        `paid order notification for ${order.order_number}`,
      ),
    )
  }
  if (!skipped(`customer receipt for ${order.order_number}`, shopEmail)) {
    jobs.push(
      send(
        { to: order.customer_email, replyTo: shopEmail, email: customerReceiptEmail(built, customer, orderUrl, { paid: true }) },
        `paid customer receipt for ${order.order_number}`,
      ),
    )
  }
  await Promise.all(jobs)
}
