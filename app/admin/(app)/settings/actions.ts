'use server'

import { revalidatePath } from 'next/cache'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { requireAdmin } from '@/lib/admin-auth'
import { poundsToPence } from '@/lib/shop/product-input'
import { sendTestEmail } from '@/lib/shop/notify'
import { isStripeConfigured } from '@/lib/shop/stripe'

export interface SettingsState {
  ok?: boolean
  errors?: Partial<Record<'checkoutMode' | 'postage' | 'notifyEmail' | 'form', string>>
}

// Save the shop settings. Runs as the signed-in admin, so the row level
// security policy on charlie_shop_settings is the real check.
export async function saveShopSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const { user, error: authError } = await requireAdmin()
  if (authError || !user) return { errors: { form: 'You are not signed in as an admin.' } }

  const errors: SettingsState['errors'] = {}

  const mode = String(formData.get('checkoutMode') ?? '')
  if (mode !== 'closed' && mode !== 'manual' && mode !== 'stripe') errors.checkoutMode = 'Choose whether the checkout is open.'
  if (mode === 'stripe' && !isStripeConfigured()) {
    errors.checkoutMode = 'Card payments need the Stripe keys set in the hosting environment first.'
  }

  const postageRaw = String(formData.get('postage') ?? '').trim().replace(/^£/, '')
  let postage: number | null = null
  if (postageRaw !== '') {
    const pence = poundsToPence(postageRaw)
    if (pence === null || pence < 0 || pence > 10000) errors.postage = 'Enter an amount in pounds, such as 3.95, or leave it blank.'
    else postage = pence
  }

  // A card payment is a fixed sum, so postage cannot be left to confirm later.
  if (mode === 'stripe' && postage === null && !errors.postage) {
    errors.postage = 'Set UK postage (0 for free) before taking card payments.'
  }

  const email = String(formData.get('notifyEmail') ?? '').trim()
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.notifyEmail = 'This does not look like an email address.'

  if (Object.keys(errors).length > 0) return { errors }

  const supabase = await createSupabaseServerClient()
  const { error } = await supabase
    .from('charlie_shop_settings')
    .update({
      checkout_mode: mode,
      uk_postage_pence: postage,
      order_notify_email: email || null,
      updated_by: user.id,
    })
    .eq('id', true)

  if (error) {
    console.error('[admin] could not save shop settings:', error.message)
    return { errors: { form: `Could not save: ${error.message}` } }
  }

  // Every shop page reads these, so refresh the lot.
  revalidatePath('/shop', 'layout')
  revalidatePath('/admin/settings')
  return { ok: true }
}

export interface TestEmailState {
  ok?: boolean
  message?: string
}

// Send a test email to the notification address saved in Settings, so the
// admin can see whether order and enquiry emails will arrive.
export async function sendTestEmailAction(_prev: TestEmailState, _formData: FormData): Promise<TestEmailState> {
  const { user, error: authError } = await requireAdmin()
  if (authError || !user) return { ok: false, message: 'You are not signed in as an admin.' }

  const supabase = await createSupabaseServerClient()
  const { data } = await supabase.from('charlie_shop_settings').select('order_notify_email').eq('id', true).maybeSingle()
  const to = (data as { order_notify_email: string | null } | null)?.order_notify_email
  if (!to) return { ok: false, message: 'Save an address under "Send new orders and enquiries to" first.' }

  const result = await sendTestEmail(to)
  return result.ok
    ? { ok: true, message: `Sent to ${to}. If it has not arrived within a few minutes, check the spam folder.` }
    : { ok: false, message: `Not sent. ${result.reason}` }
}
