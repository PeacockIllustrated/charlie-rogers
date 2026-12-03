import { createSupabaseServiceClient } from '@/lib/supabase/server'
import {
  creditedChannel,
  parseAttribution,
  readSourceAnswers,
  type Attribution,
  type Channel,
  type HeardAbout,
} from './attribution'

// Writes the "where did they come from" columns onto an order or enquiry that
// has already been saved. Kept apart from the save itself, on purpose: if the
// 20261203090000 migration has not been run yet the update fails, is logged,
// and the order or enquiry stands untouched. A question nobody has to answer
// must never cost a sale. Server only.

export interface SourceRecord {
  heardAbout: HeardAbout | null
  buyReason: string | null
  channel: Channel
  attribution: Attribution
}

export function sourceFromForm(formData: FormData): SourceRecord {
  const answers = readSourceAnswers({
    heardAbout: formData.get('heardAbout'),
    buyReason: formData.get('buyReason'),
  })
  const attribution = parseAttribution(formData.get('attribution'))
  return { ...answers, attribution, channel: creditedChannel(attribution) }
}

export async function recordSource(
  table: 'charlie_orders' | 'charlie_enquiries',
  id: string,
  source: SourceRecord,
): Promise<void> {
  try {
    const supabase = createSupabaseServiceClient()
    const { error } = await supabase
      .from(table)
      .update({
        heard_about: source.heardAbout,
        buy_reason: source.buyReason,
        channel: source.channel,
        attribution: source.attribution,
      })
      .eq('id', id)
    if (error) console.error(`[shop] could not record where ${table} ${id} came from:`, error.message)
  } catch (err) {
    console.error(`[shop] could not record where ${table} ${id} came from:`, String(err))
  }
}

// The admin views read these columns separately from the main listing, so a
// missing migration shows "not recorded" instead of breaking the page.
export interface SourceRow {
  id: string
  heard_about: HeardAbout | null
  buy_reason: string | null
  channel: Channel | null
  attribution: Attribution | null
}

export const SOURCE_COLUMNS = 'id, heard_about, buy_reason, channel, attribution'
