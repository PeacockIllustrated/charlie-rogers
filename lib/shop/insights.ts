// Sales and enquiries by where they came from, for /admin/insights and the
// monthly figures Tom shows Brian. Pure, so the sums can be tested.

import {
  CHANNEL_LABELS,
  HEARD_ABOUT,
  SOCIAL_CHANNELS,
  channelOfAnswer,
  type Attribution,
  type Channel,
  type HeardAbout,
} from './attribution.ts'

export interface InsightOrder {
  id: string
  status: string
  total_pence: number
  created_at: string
  heard_about: HeardAbout | null
  buy_reason: string | null
  channel: Channel | null
  attribution: Attribution | null
  customer_name?: string
  order_number?: string
}

export interface InsightEnquiry {
  id: string
  created_at: string
  product_title: string
  heard_about: HeardAbout | null
  buy_reason: string | null
  channel: Channel | null
  attribution: Attribution | null
  name?: string
}

// Money that has come in.
export const TAKEN_STATUSES = new Set(['paid', 'shipped', 'completed'])
// Orders that still count as demand. Cancelled and refunded do not.
export const LIVE_STATUSES = new Set(['pending', 'paid', 'shipped', 'completed'])

const SOCIAL_ANSWERS = new Set<HeardAbout>(['facebook', 'instagram', 'tiktok', 'linkedin'])

// Social, by either kind of evidence: a tagged or referred social visit, or
// the customer saying so.
export function isSocial(row: { channel: Channel | null; heard_about: HeardAbout | null }): boolean {
  return (row.channel !== null && SOCIAL_CHANNELS.includes(row.channel)) || (row.heard_about !== null && SOCIAL_ANSWERS.has(row.heard_about))
}

// The single channel a row is shown under. The tracked visit wins; when the
// browser saw nothing useful, the customer's own answer fills in.
export function reportChannel(row: { channel: Channel | null; heard_about: HeardAbout | null }): Channel | 'said_other' {
  if (row.channel && row.channel !== 'direct') return row.channel
  const fromAnswer = channelOfAnswer(row.heard_about)
  if (fromAnswer) return fromAnswer
  if (row.heard_about) return 'said_other'
  return 'direct'
}

export const REPORT_CHANNEL_LABELS: Record<Channel | 'said_other', string> = {
  ...CHANNEL_LABELS,
  said_other: 'Word of mouth, gallery, book or press',
}

export interface ChannelRow {
  channel: Channel | 'said_other'
  label: string
  enquiries: number
  orders: number
  takenPence: number
  pendingPence: number
}

export interface MonthSummary {
  orders: number
  enquiries: number
  takenPence: number
  pendingPence: number
  socialOrders: number
  socialEnquiries: number
  socialTakenPence: number
  // Share of orders and enquiries together that social brought in, 0 to 1.
  socialShare: number
  // How many rows carry any evidence at all, so the page can say when the
  // figures rest on too little.
  recorded: number
  channels: ChannelRow[]
  answers: Array<{ value: HeardAbout; label: string; count: number }>
  campaigns: Array<{ campaign: string; content: string | null; orders: number; enquiries: number; takenPence: number }>
  reasons: Array<{ text: string; who: string; at: string }>
}

const ORDER: Array<Channel | 'said_other'> = [
  'facebook',
  'instagram',
  'tiktok',
  'linkedin',
  'social_other',
  'search',
  'email',
  'referral',
  'said_other',
  'direct',
]

export function summarise(ordersIn: InsightOrder[], enquiries: InsightEnquiry[]): MonthSummary {
  const orders = ordersIn.filter((o) => LIVE_STATUSES.has(o.status))
  const rows = new Map<Channel | 'said_other', ChannelRow>()
  const row = (c: Channel | 'said_other') => {
    let r = rows.get(c)
    if (!r) {
      r = { channel: c, label: REPORT_CHANNEL_LABELS[c], enquiries: 0, orders: 0, takenPence: 0, pendingPence: 0 }
      rows.set(c, r)
    }
    return r
  }

  let takenPence = 0
  let pendingPence = 0
  let socialOrders = 0
  let socialTakenPence = 0
  for (const o of orders) {
    const r = row(reportChannel(o))
    r.orders += 1
    const taken = TAKEN_STATUSES.has(o.status)
    if (taken) {
      r.takenPence += o.total_pence
      takenPence += o.total_pence
    } else {
      r.pendingPence += o.total_pence
      pendingPence += o.total_pence
    }
    if (isSocial(o)) {
      socialOrders += 1
      if (taken) socialTakenPence += o.total_pence
    }
  }

  let socialEnquiries = 0
  for (const e of enquiries) {
    row(reportChannel(e)).enquiries += 1
    if (isSocial(e)) socialEnquiries += 1
  }

  const answers = HEARD_ABOUT.map((h) => ({
    value: h.value,
    label: h.label,
    count: [...orders, ...enquiries].filter((r) => r.heard_about === h.value).length,
  }))
    .filter((a) => a.count > 0)
    .sort((a, b) => b.count - a.count)

  const campaignMap = new Map<string, MonthSummary['campaigns'][number]>()
  const campaignOf = (a: Attribution | null) => a?.last?.campaign ?? a?.first?.campaign ?? null
  const contentOf = (a: Attribution | null) => (a?.last?.campaign ? a.last.content : a?.first?.content) ?? null
  for (const o of orders) {
    const c = campaignOf(o.attribution)
    if (!c) continue
    const content = contentOf(o.attribution)
    const key = `${c}|${content ?? ''}`
    const m = campaignMap.get(key) ?? { campaign: c, content, orders: 0, enquiries: 0, takenPence: 0 }
    m.orders += 1
    if (TAKEN_STATUSES.has(o.status)) m.takenPence += o.total_pence
    campaignMap.set(key, m)
  }
  for (const e of enquiries) {
    const c = campaignOf(e.attribution)
    if (!c) continue
    const content = contentOf(e.attribution)
    const key = `${c}|${content ?? ''}`
    const m = campaignMap.get(key) ?? { campaign: c, content, orders: 0, enquiries: 0, takenPence: 0 }
    m.enquiries += 1
    campaignMap.set(key, m)
  }

  const reasons = [
    ...orders.filter((o) => o.buy_reason).map((o) => ({ text: o.buy_reason as string, who: firstName(o.customer_name), at: o.created_at })),
    ...enquiries.filter((e) => e.buy_reason).map((e) => ({ text: e.buy_reason as string, who: firstName(e.name), at: e.created_at })),
  ].sort((a, b) => b.at.localeCompare(a.at))

  const total = orders.length + enquiries.length
  const recorded = [...orders, ...enquiries].filter((r) => r.heard_about || (r.channel && r.channel !== 'direct')).length

  return {
    orders: orders.length,
    enquiries: enquiries.length,
    takenPence,
    pendingPence,
    socialOrders,
    socialEnquiries,
    socialTakenPence,
    socialShare: total === 0 ? 0 : (socialOrders + socialEnquiries) / total,
    recorded,
    channels: ORDER.map((c) => rows.get(c)).filter((r): r is ChannelRow => Boolean(r)),
    answers,
    campaigns: [...campaignMap.values()].sort((a, b) => b.takenPence - a.takenPence || b.orders - a.orders || b.enquiries - a.enquiries),
    reasons,
  }
}

function firstName(name: string | undefined): string {
  return name?.trim().split(/\s+/)[0] ?? 'A customer'
}

// "2026-12" for the month a date falls in, in UK time.
export function monthKey(d: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit' }).formatToParts(d)
  const y = parts.find((p) => p.type === 'year')?.value
  const m = parts.find((p) => p.type === 'month')?.value
  return `${y}-${m}`
}

// The start and end of a "2026-12" month, as ISO strings, plus its neighbours.
// Uses midnight UTC on the 1st, which is within an hour of UK midnight; close
// enough for a monthly report, and it never double counts.
export function monthRange(key: string): { start: string; end: string; prev: string; next: string; label: string } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(key)
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  if (mo < 1 || mo > 12) return null
  const start = new Date(Date.UTC(y, mo - 1, 1))
  const end = new Date(Date.UTC(y, mo, 1))
  const prev = new Date(Date.UTC(y, mo - 2, 1))
  const k = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
  return {
    start: start.toISOString(),
    end: end.toISOString(),
    prev: k(prev),
    next: k(end),
    label: new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(start),
  }
}
