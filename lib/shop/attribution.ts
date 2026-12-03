// Where a customer came from. Pure, like checkout-input.ts, so the browser
// capture, the server actions and the tests share one set of rules.
//
// Two kinds of evidence are kept for every order and enquiry, because each
// covers the other's blind spot:
//
// - What the customer says. "How did you hear about Charlie Rogers?" is asked
//   on the checkout and the enquiry form. It catches word of mouth, the
//   gallery and the book, which leave no trace in a browser, and a Facebook
//   post someone saw on Monday and acted on from Google on Friday.
// - What the browser saw. The first and the latest visit that arrived with a
//   tag (utm_source and friends) or from another site are stored in the
//   visitor's browser by components/AttributionCapture.tsx and sent with the
//   form. This is what proves a social link was clicked.
//
// Nothing here identifies a person. It is the same information any analytics
// tool records about a visit, tied to an order the customer chose to place.

export const HEARD_ABOUT = [
  { value: 'facebook', label: 'Facebook' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'search', label: 'Google or another search' },
  { value: 'word_of_mouth', label: 'Word of mouth, a friend or family' },
  { value: 'gallery', label: 'The gallery or an exhibition' },
  { value: 'book', label: 'The book' },
  { value: 'press', label: 'A newspaper, magazine, radio or TV' },
  { value: 'other', label: 'Somewhere else' },
] as const

export type HeardAbout = (typeof HEARD_ABOUT)[number]['value']

export const HEARD_ABOUT_LABELS = Object.fromEntries(HEARD_ABOUT.map((h) => [h.value, h.label])) as Record<
  HeardAbout,
  string
>

export const BUY_REASON_LIMIT = 500

// The channel a visit is filed under. The social ones are named one by one,
// since proving each platform's worth is the point.
export type Channel =
  | 'facebook'
  | 'instagram'
  | 'tiktok'
  | 'linkedin'
  | 'social_other'
  | 'search'
  | 'email'
  | 'referral'
  | 'direct'

export const CHANNEL_LABELS: Record<Channel, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  linkedin: 'LinkedIn',
  social_other: 'Other social',
  search: 'Search',
  email: 'Email',
  referral: 'Another website',
  direct: 'Direct or unknown',
}

export const SOCIAL_CHANNELS: readonly Channel[] = ['facebook', 'instagram', 'tiktok', 'linkedin', 'social_other']

// One visit, as remembered by the browser.
export interface Touch {
  source: string | null
  medium: string | null
  campaign: string | null
  content: string | null
  // Host only, never the full address: a referring URL can carry someone
  // else's personal details in its query string.
  referrer: string | null
  // Path only, no query string, for the same reason.
  landing: string | null
  // ISO date and time of the visit.
  at: string | null
}

export interface Attribution {
  first: Touch | null
  last: Touch | null
}

const FIELD_LIMIT = 100

function clean(v: unknown, limit = FIELD_LIMIT): string | null {
  if (typeof v !== 'string') return null
  // Letters, digits and the punctuation tags actually use. Anything else is
  // dropped rather than escaped, so a stored value is always safe to show.
  const s = v.trim().toLowerCase().replace(/[^a-z0-9 ._\-/:+]/g, '').slice(0, limit)
  return s || null
}

function cleanPath(v: unknown): string | null {
  if (typeof v !== 'string' || !v.startsWith('/')) return null
  const path = v.split(/[?#]/)[0].replace(/[^A-Za-z0-9._\-/]/g, '').slice(0, 200)
  return path || null
}

function cleanDate(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const t = Date.parse(v)
  return Number.isFinite(t) ? new Date(t).toISOString() : null
}

function cleanTouch(raw: unknown): Touch | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const touch: Touch = {
    source: clean(r.source),
    medium: clean(r.medium),
    campaign: clean(r.campaign),
    content: clean(r.content),
    referrer: clean(r.referrer),
    landing: cleanPath(r.landing),
    at: cleanDate(r.at),
  }
  return Object.values(touch).some(Boolean) ? touch : null
}

// Whatever the browser sent, as a string of JSON, made safe to store. Never
// throws: a missing or mangled value is simply no evidence.
export function parseAttribution(raw: unknown): Attribution {
  let value: unknown = raw
  if (typeof raw === 'string') {
    if (raw.length > 4000) return { first: null, last: null }
    try {
      value = JSON.parse(raw)
    } catch {
      return { first: null, last: null }
    }
  }
  if (!value || typeof value !== 'object') return { first: null, last: null }
  const v = value as Record<string, unknown>
  return { first: cleanTouch(v.first), last: cleanTouch(v.last) }
}

// Hosts that mean a platform, including the redirectors each one wraps
// outgoing links in (l.facebook.com, lm.facebook.com, l.instagram.com, t.co).
const HOSTS: Array<[RegExp, Channel]> = [
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/, 'facebook'],
  [/(^|\.)(instagram\.com)$/, 'instagram'],
  [/(^|\.)(tiktok\.com)$/, 'tiktok'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'linkedin'],
  [/(^|\.)(t\.co|twitter\.com|x\.com|threads\.net|pinterest\.[a-z.]+|reddit\.com|youtube\.com|bsky\.app|whatsapp\.com|nextdoor\.co\.uk|nextdoor\.com)$/, 'social_other'],
  [/(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|yahoo\.com|ecosia\.org|search\.brave\.com)$/, 'search'],
  [/(^|\.)(mail\.google\.com|outlook\.live\.com|outlook\.office\.com|mail\.yahoo\.com)$/, 'email'],
]

const SOURCES: Array<[RegExp, Channel]> = [
  [/^(facebook|fb|meta|messenger)$/, 'facebook'],
  [/^(instagram|ig)$/, 'instagram'],
  [/^(tiktok|tt)$/, 'tiktok'],
  [/^(linkedin|li)$/, 'linkedin'],
  [/^(twitter|x|threads|pinterest|youtube|reddit|whatsapp|nextdoor|bluesky)$/, 'social_other'],
  [/^(google|bing|duckduckgo|ecosia)$/, 'search'],
  [/^(email|newsletter|mailchimp|make)$/, 'email'],
]

function channelOfHost(host: string): Channel | null {
  // Email hosts are checked before search, since mail.google.com is both.
  const email = HOSTS.find(([re, c]) => c === 'email' && re.test(host))
  if (email) return 'email'
  for (const [re, c] of HOSTS) if (c !== 'email' && re.test(host)) return c
  return null
}

// The channel one visit belongs to. A tag wins over the referrer, because the
// tag is ours and the referrer is often stripped (apps, privacy settings).
export function channelOf(touch: Touch | null): Channel {
  if (!touch) return 'direct'
  if (touch.source) {
    for (const [re, c] of SOURCES) if (re.test(touch.source)) return c
    if (touch.medium === 'email') return 'email'
    if (touch.medium && /social/.test(touch.medium)) return 'social_other'
    const byHost = channelOfHost(touch.source)
    if (byHost) return byHost
    return 'referral'
  }
  if (touch.medium === 'email') return 'email'
  if (touch.referrer) return channelOfHost(touch.referrer) ?? 'referral'
  return 'direct'
}

// The single channel an order is credited to: the latest tagged or referred
// visit, falling back to the first. Last touch is the usual convention, and
// it is what answers "did this week's post sell anything".
export function creditedChannel(a: Attribution): Channel {
  const last = channelOf(a.last)
  if (last !== 'direct') return last
  return channelOf(a.first)
}

// The platform the customer named, as a channel, so the two kinds of evidence
// can be compared side by side.
export function channelOfAnswer(answer: HeardAbout | null): Channel | null {
  switch (answer) {
    case 'facebook':
    case 'instagram':
    case 'tiktok':
    case 'linkedin':
    case 'search':
      return answer
    default:
      return null
  }
}

// Build a touch from the address a visitor landed on and the page they came
// from. Returns null for a visit that carries no evidence (typed in, or an
// internal click), which the capture then ignores.
export function touchFromVisit(href: string, referrer: string, at: Date): Touch | null {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return null
  }
  const p = url.searchParams
  let refHost: string | null = null
  if (referrer) {
    try {
      const r = new URL(referrer)
      const own = url.hostname.replace(/^www\./, '')
      const host = r.hostname.replace(/^www\./, '')
      if (host && host !== own) refHost = host
    } catch {
      refHost = null
    }
  }
  // Facebook adds fbclid to every outbound link, even when the app strips the
  // referrer. Same idea for Google Ads and TikTok.
  const clickSource = p.get('fbclid') ? 'facebook' : p.get('ttclid') ? 'tiktok' : p.get('gclid') ? 'google' : null

  const touch: Touch = {
    source: clean(p.get('utm_source')) ?? (refHost ? null : clickSource),
    medium: clean(p.get('utm_medium')),
    campaign: clean(p.get('utm_campaign')),
    content: clean(p.get('utm_content')),
    referrer: clean(refHost),
    landing: cleanPath(url.pathname),
    at: at.toISOString(),
  }
  if (!touch.source && !touch.medium && !touch.campaign && !touch.referrer) return null
  return touch
}

export interface SourceAnswers {
  heardAbout: HeardAbout | null
  buyReason: string | null
}

// The two optional questions on the forms. Optional, so nothing here can fail
// an order: an unknown answer is dropped and an over-long reason is cut.
export function readSourceAnswers(form: Record<string, unknown>): SourceAnswers {
  const h = form.heardAbout
  const heardAbout = HEARD_ABOUT.some((o) => o.value === h) ? (h as HeardAbout) : null
  const r = typeof form.buyReason === 'string' ? form.buyReason.trim().replace(/\s+/g, ' ') : ''
  return { heardAbout, buyReason: r ? r.slice(0, BUY_REASON_LIMIT) : null }
}

// Tagged links for posts. One source per platform, medium "social", a
// campaign per month or push, and content naming the post, so a sale can be
// traced to the exact reel.
export function taggedLink(
  path: string,
  tag: { source: string; campaign: string; content?: string; medium?: string },
  origin = 'https://www.charlierogers.art',
): string {
  const url = new URL(path.startsWith('/') ? path : `/${path}`, origin)
  url.searchParams.set('utm_source', tag.source)
  url.searchParams.set('utm_medium', tag.medium ?? 'social')
  url.searchParams.set('utm_campaign', tag.campaign)
  if (tag.content) url.searchParams.set('utm_content', tag.content)
  return url.toString()
}
