import { CHANNEL_LABELS, HEARD_ABOUT_LABELS } from '@/lib/shop/attribution'
import type { SourceRow } from '@/lib/shop/attribution-store'
import type { createSupabaseServerClient } from '@/lib/supabase/server'

// One line under an order or enquiry in the admin: how they found the site,
// in their words and as tracked, and why they bought, if they said.
export function SourceLine({ row }: { row: SourceRow | undefined }) {
  if (!row) return null
  const said = row.heard_about ? HEARD_ABOUT_LABELS[row.heard_about] : null
  const tracked = row.channel && row.channel !== 'direct' ? CHANNEL_LABELS[row.channel] : null
  const t = row.attribution?.last ?? row.attribution?.first ?? null
  const post = t?.campaign ? [t.campaign, t.content].filter(Boolean).join(', ') : null
  if (!said && !tracked && !row.buy_reason) {
    return <p className="mt-3 font-sans text-xs text-ink-mute">Found us: not recorded</p>
  }
  return (
    <div className="mt-3 space-y-1 font-sans text-small text-ink-soft">
      <p>
        <span className="text-xs uppercase tracking-eyebrow text-ink-mute">Found us </span>
        {said ? `said ${said}` : 'did not say'}
        {tracked && `, arrived from ${tracked}`}
        {post && <span className="text-ink-mute"> ({post})</span>}
      </p>
      {row.buy_reason && <p className="font-serif italic text-ink">&ldquo;{row.buy_reason}&rdquo;</p>}
    </div>
  )
}

export async function fetchSources(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  table: 'charlie_orders' | 'charlie_enquiries',
  ids: string[],
): Promise<Map<string, SourceRow>> {
  if (ids.length === 0) return new Map()
  const { data, error } = await supabase.from(table).select('id, heard_about, buy_reason, channel, attribution').in('id', ids)
  if (error || !data) return new Map()
  return new Map((data as SourceRow[]).map((r) => [r.id, r]))
}
