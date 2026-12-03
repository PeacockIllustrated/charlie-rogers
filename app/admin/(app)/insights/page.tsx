import Link from 'next/link'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { formatPence } from '@/lib/shop/utils'
import { monthKey, monthRange, summarise, type InsightEnquiry, type InsightOrder } from '@/lib/shop/insights'
import { LinkBuilder } from './LinkBuilder'

export const dynamic = 'force-dynamic'

// Where this month's orders and enquiries came from, so the social media work
// can be judged on what it sells. Visits themselves are counted by Vercel Web
// Analytics; this page is the part only the shop knows: who bought.

const ORDER_SOURCE = 'id, order_number, status, total_pence, created_at, customer_name, heard_about, buy_reason, channel, attribution'
const ENQUIRY_SOURCE = 'id, created_at, product_title, name, heard_about, buy_reason, channel, attribution'

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="border border-rule bg-paper p-5">
      <p className="font-sans text-xs uppercase tracking-eyebrow text-ink-mute">{label}</p>
      <p className="mt-2 font-serif text-h2 leading-none text-ink">{value}</p>
      {note && <p className="mt-2 font-sans text-xs text-ink-mute">{note}</p>}
    </div>
  )
}

export default async function InsightsPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams
  const key = m && monthRange(m) ? m : monthKey(new Date())
  const range = monthRange(key)!
  const isCurrent = key === monthKey(new Date())

  const supabase = await createSupabaseServerClient()
  const [ordersRes, enquiriesRes] = await Promise.all([
    supabase.from('charlie_orders').select(ORDER_SOURCE).gte('created_at', range.start).lt('created_at', range.end).limit(2000),
    supabase.from('charlie_enquiries').select(ENQUIRY_SOURCE).gte('created_at', range.start).lt('created_at', range.end).limit(2000),
  ])
  const missing = ordersRes.error || enquiriesRes.error
  const summary = summarise((ordersRes.data as InsightOrder[] | null) ?? [], (enquiriesRes.data as InsightEnquiry[] | null) ?? [])
  const maxAnswer = Math.max(1, ...summary.answers.map((a) => a.count))
  const campaign = key

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-h1">Insights</h1>
          <p className="mt-1 max-w-reading font-sans text-small text-ink-mute">
            Where orders and enquiries came from. A sale counts as social when the customer arrived from a social post, or said that is how they heard.
          </p>
        </div>
        <nav className="flex items-center gap-2 font-sans text-small" aria-label="Month">
          <Link href={`/admin/insights?m=${range.prev}`} className="btn-admin-outline">
            Previous
          </Link>
          <span className="px-2 font-serif text-h4">{range.label}</span>
          {!isCurrent && (
            <Link href={`/admin/insights?m=${range.next}`} className="btn-admin-outline">
              Next
            </Link>
          )}
        </nav>
      </div>

      {missing && (
        <div role="alert" className="border border-bensham/30 bg-bensham/5 px-4 py-3 font-sans text-small text-bensham">
          Sources are not being recorded yet. Run the migration 20261203090000_charlie-shop-attribution.sql in the Supabase SQL editor, then reload this page.
          <span className="mt-1 block text-ink-mute">{(ordersRes.error ?? enquiriesRes.error)?.message}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Sales taken" value={formatPence(summary.takenPence)} note={summary.pendingPence ? `${formatPence(summary.pendingPence)} more awaiting payment` : undefined} />
        <Tile label="Orders" value={String(summary.orders)} note={`${summary.socialOrders} from social`} />
        <Tile label="Enquiries" value={String(summary.enquiries)} note={`${summary.socialEnquiries} from social`} />
        <Tile
          label="Brought in by social"
          value={`${Math.round(summary.socialShare * 100)}%`}
          note={summary.socialTakenPence ? `${formatPence(summary.socialTakenPence)} in sales` : 'of orders and enquiries'}
        />
      </div>

      <section className="border border-rule bg-paper">
        <h2 className="border-b border-rule px-5 py-4 font-serif text-h3">By source</h2>
        {summary.channels.length === 0 ? (
          <p className="px-5 py-6 font-sans text-small text-ink-mute">Nothing yet this month.</p>
        ) : (
          <table className="w-full font-sans text-small">
            <thead>
              <tr className="border-b border-rule text-left text-xs uppercase tracking-eyebrow text-ink-mute">
                <th className="px-5 py-3 font-normal">Source</th>
                <th className="px-5 py-3 text-right font-normal">Enquiries</th>
                <th className="px-5 py-3 text-right font-normal">Orders</th>
                <th className="px-5 py-3 text-right font-normal">Sales taken</th>
              </tr>
            </thead>
            <tbody>
              {summary.channels.map((c) => (
                <tr key={c.channel} className="border-b border-rule last:border-0">
                  <td className="px-5 py-3 text-ink">{c.label}</td>
                  <td className="px-5 py-3 text-right">{c.enquiries}</td>
                  <td className="px-5 py-3 text-right">{c.orders}</td>
                  <td className="px-5 py-3 text-right">
                    {formatPence(c.takenPence)}
                    {c.pendingPence > 0 && <span className="block text-xs text-ink-mute">+{formatPence(c.pendingPence)} awaiting</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="border-t border-rule px-5 py-3 font-sans text-xs text-ink-mute">
          {summary.recorded} of {summary.orders + summary.enquiries} carry a source. The rest arrived by a typed address or a bookmark and skipped the question.
        </p>
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section className="border border-rule bg-paper">
          <h2 className="border-b border-rule px-5 py-4 font-serif text-h3">What customers said</h2>
          {summary.answers.length === 0 ? (
            <p className="px-5 py-6 font-sans text-small text-ink-mute">Nobody has answered yet this month.</p>
          ) : (
            <ul className="space-y-3 px-5 py-5">
              {summary.answers.map((a) => (
                <li key={a.value} className="font-sans text-small">
                  <div className="flex justify-between gap-3">
                    <span className="text-ink">{a.label}</span>
                    <span className="text-ink-soft">{a.count}</span>
                  </div>
                  <div className="mt-1 h-2 bg-paper-warm">
                    <div className="h-2 bg-bensham" style={{ width: `${(a.count / maxAnswer) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="border border-rule bg-paper">
          <h2 className="border-b border-rule px-5 py-4 font-serif text-h3">In their words</h2>
          {summary.reasons.length === 0 ? (
            <p className="px-5 py-6 font-sans text-small text-ink-mute">No one has said why yet this month.</p>
          ) : (
            <ul className="divide-y divide-rule">
              {summary.reasons.slice(0, 8).map((r, i) => (
                <li key={i} className="px-5 py-4">
                  <p className="font-serif text-body text-ink">&ldquo;{r.text}&rdquo;</p>
                  <p className="mt-1 font-sans text-xs text-ink-mute">{r.who}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {summary.campaigns.length > 0 && (
        <section className="border border-rule bg-paper">
          <h2 className="border-b border-rule px-5 py-4 font-serif text-h3">By post</h2>
          <table className="w-full font-sans text-small">
            <thead>
              <tr className="border-b border-rule text-left text-xs uppercase tracking-eyebrow text-ink-mute">
                <th className="px-5 py-3 font-normal">Campaign and post</th>
                <th className="px-5 py-3 text-right font-normal">Enquiries</th>
                <th className="px-5 py-3 text-right font-normal">Orders</th>
                <th className="px-5 py-3 text-right font-normal">Sales taken</th>
              </tr>
            </thead>
            <tbody>
              {summary.campaigns.map((c) => (
                <tr key={`${c.campaign}|${c.content ?? ''}`} className="border-b border-rule last:border-0">
                  <td className="px-5 py-3 text-ink">
                    {c.campaign}
                    {c.content && <span className="text-ink-mute">, {c.content}</span>}
                  </td>
                  <td className="px-5 py-3 text-right">{c.enquiries}</td>
                  <td className="px-5 py-3 text-right">{c.orders}</td>
                  <td className="px-5 py-3 text-right">{formatPence(c.takenPence)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="border border-rule bg-paper p-5">
        <h2 className="font-serif text-h3">Make a link for a post</h2>
        <p className="mt-2 max-w-reading font-sans text-small text-ink-soft">
          Use this link in the post or the bio instead of the plain address. Anyone who follows it and later orders or enquires is counted under that post above, even if they come back days later.
        </p>
        <div className="mt-5">
          <LinkBuilder campaign={campaign} />
        </div>
      </section>

      <p className="font-sans text-xs text-ink-mute">
        Visits, pages and where visitors came from are counted separately in Vercel Web Analytics, under the charlie-rogers project.
      </p>
    </div>
  )
}
