import { createSupabaseServerClient } from '@/lib/supabase/server'
import { canStoreOrders } from '@/lib/shop/orders'
import { penceToPounds } from '@/lib/shop/product-input'
import { SettingsForm } from './SettingsForm'
import { TestEmailButton } from './TestEmailButton'
import { emailSetup } from '@/lib/shop/notify'
import { isStripeConfigured } from '@/lib/shop/stripe'

export const dynamic = 'force-dynamic'

export default async function AdminSettingsPage() {
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase
    .from('charlie_shop_settings')
    .select('checkout_mode, uk_postage_pence, order_notify_email, updated_at')
    .eq('id', true)
    .maybeSingle()

  const row = data as {
    checkout_mode: string
    uk_postage_pence: number | null
    order_notify_email: string | null
    updated_at: string
  } | null

  // Things only the hosting environment can change. Shown as yes or no, never
  // the values: two of them are secrets.
  const environment = [
    { label: 'Orders can be saved', ok: canStoreOrders(), fix: 'Set SUPABASE_SERVICE_ROLE_KEY in the hosting environment.' },
    {
      label: 'Order and enquiry emails can be sent',
      ok: emailSetup().ok,
      fix: `Set ${emailSetup().missing.join(' and ')} in Vercel, under Settings, Environment Variables. Until then orders and enquiries are saved here but nobody is emailed.`,
    },
    {
      label: 'Card payments can be taken',
      ok: isStripeConfigured(),
      fix: 'Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET from the gallery\'s own Stripe account. See "Taking card payments" in docs/SHOP.md.',
    },
  ]

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h1 className="font-serif text-h1">Settings</h1>
        <p className="mt-1 font-sans text-small text-ink-mute">
          How the shop takes orders. Changes apply as soon as they are saved.
        </p>
      </div>

      {error || !row ? (
        <div role="alert" className="border border-bensham/30 bg-bensham/5 px-4 py-3 font-sans text-small text-bensham">
          The settings table is not in the database yet. Apply the migration
          20261006150000_charlie-shop-orders.sql, then reload this page.
          {error && <span className="mt-1 block text-ink-mute">{error.message}</span>}
        </div>
      ) : (
        <div className="border border-rule bg-paper p-6">
          <SettingsForm
            initial={{
              checkoutMode: row.checkout_mode,
              postage: row.uk_postage_pence === null ? '' : penceToPounds(row.uk_postage_pence),
              notifyEmail: row.order_notify_email ?? '',
            }}
            stripeReady={isStripeConfigured()}
          />
          <p className="mt-6 font-sans text-xs text-ink-mute">
            Last changed{' '}
            {new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/London' }).format(new Date(row.updated_at))}
            .
          </p>
        </div>
      )}

      <section>
        <h2 className="input-label">Set by the hosting environment</h2>
        <ul className="mt-2 divide-y divide-rule border border-rule bg-paper">
          {environment.map((item) => (
            <li key={item.label} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 font-sans text-small">
              <span className="text-ink">{item.label}</span>
              <span className={item.ok ? 'text-ink-soft' : 'text-bensham'}>{item.ok ? 'Yes' : `No. ${item.fix}`}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="border border-rule bg-paper p-6">
        <h2 className="font-serif text-h3">Check that email works</h2>
        <p className="mt-2 max-w-reading font-sans text-small text-ink-soft">
          Sends a short test message to the address above, the same way an order
          or enquiry email is sent.
        </p>
        <div className="mt-4">
          <TestEmailButton disabled={!row?.order_notify_email} />
        </div>
      </section>
    </div>
  )
}
