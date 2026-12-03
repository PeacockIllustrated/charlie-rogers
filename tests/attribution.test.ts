// Run with: pnpm test
//
// Covers lib/shop/attribution.ts and lib/shop/insights.ts: how a visit is
// credited to a channel, what the forms may store, and the monthly sums.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  channelOf,
  creditedChannel,
  parseAttribution,
  readSourceAnswers,
  taggedLink,
  touchFromVisit,
} from '../lib/shop/attribution.ts'
import { monthRange, summarise, type InsightOrder } from '../lib/shop/insights.ts'

const at = new Date('2026-12-04T10:00:00Z')

test('a tagged Facebook link is credited to Facebook', () => {
  const t = touchFromVisit('https://www.charlierogers.art/shop?utm_source=facebook&utm_medium=social&utm_campaign=2026-12&utm_content=snow-reel', '', at)
  assert.ok(t)
  assert.equal(t.source, 'facebook')
  assert.equal(t.campaign, '2026-12')
  assert.equal(t.content, 'snow-reel')
  assert.equal(t.landing, '/shop')
  assert.equal(channelOf(t), 'facebook')
})

test('an untagged click from the Facebook app is still Facebook, by fbclid or referrer', () => {
  const byClick = touchFromVisit('https://www.charlierogers.art/?fbclid=abc123', '', at)
  assert.equal(channelOf(byClick), 'facebook')
  const byRef = touchFromVisit('https://www.charlierogers.art/', 'https://l.facebook.com/l.php?u=x', at)
  assert.equal(byRef?.referrer, 'l.facebook.com')
  assert.equal(channelOf(byRef), 'facebook')
  assert.equal(channelOf(touchFromVisit('https://www.charlierogers.art/', 'https://l.instagram.com/', at)), 'instagram')
})

test('search, email and other sites are told apart', () => {
  assert.equal(channelOf(touchFromVisit('https://www.charlierogers.art/', 'https://www.google.co.uk/', at)), 'search')
  assert.equal(channelOf(touchFromVisit('https://www.charlierogers.art/', 'https://mail.google.com/', at)), 'email')
  assert.equal(channelOf(touchFromVisit('https://www.charlierogers.art/', 'https://www.gateshead.gov.uk/article/1', at)), 'referral')
})

test('an internal click or a typed address carries no evidence', () => {
  assert.equal(touchFromVisit('https://www.charlierogers.art/shop', 'https://www.charlierogers.art/', at), null)
  assert.equal(touchFromVisit('https://www.charlierogers.art/shop', '', at), null)
  assert.equal(touchFromVisit('https://www.charlierogers.art/shop', 'https://charlierogers.art/', at), null)
})

test('the referrer keeps its host only and the landing page drops its query', () => {
  const t = touchFromVisit('https://www.charlierogers.art/shop/pop-1967?utm_source=ig&email=a@b.com', 'https://example.com/path?name=Jo', at)
  assert.equal(t?.referrer, 'example.com')
  assert.equal(t?.landing, '/shop/pop-1967')
  assert.equal(channelOf(t), 'instagram')
})

test('the latest visit is credited, falling back to the first', () => {
  const fb = { source: 'facebook', medium: 'social', campaign: null, content: null, referrer: null, landing: '/', at: null }
  const google = { source: null, medium: null, campaign: null, content: null, referrer: 'google.com', landing: '/', at: null }
  assert.equal(creditedChannel({ first: fb, last: google }), 'search')
  assert.equal(creditedChannel({ first: fb, last: null }), 'facebook')
  assert.equal(creditedChannel({ first: null, last: null }), 'direct')
})

test('whatever the browser sends is made safe, and junk is no evidence', () => {
  assert.deepEqual(parseAttribution('not json'), { first: null, last: null })
  assert.deepEqual(parseAttribution(null), { first: null, last: null })
  assert.deepEqual(parseAttribution('x'.repeat(5000)), { first: null, last: null })
  const a = parseAttribution(JSON.stringify({ last: { source: '<script>Facebook</script>', landing: '/shop?x=1', at: 'nonsense' } }))
  assert.equal(a.last?.source, 'scriptfacebook/script')
  assert.equal(a.last?.landing, '/shop')
  assert.equal(a.last?.at, null)
})

test('the form answers are optional and checked against the list', () => {
  assert.deepEqual(readSourceAnswers({ heardAbout: 'instagram', buyReason: '  My nan lived   on Cotfield Street ' }), {
    heardAbout: 'instagram',
    buyReason: 'My nan lived on Cotfield Street',
  })
  assert.deepEqual(readSourceAnswers({ heardAbout: 'myspace', buyReason: '' }), { heardAbout: null, buyReason: null })
  assert.equal(readSourceAnswers({ buyReason: 'a'.repeat(900) }).buyReason?.length, 500)
})

test('tagged links are built the same way every time', () => {
  assert.equal(
    taggedLink('/shop', { source: 'facebook', campaign: '2026-12', content: 'snow-reel' }),
    'https://www.charlierogers.art/shop?utm_source=facebook&utm_medium=social&utm_campaign=2026-12&utm_content=snow-reel',
  )
})

test('a month sums sales, enquiries and the social share', () => {
  const order = (o: Partial<InsightOrder>): InsightOrder => ({
    id: Math.random().toString(),
    status: 'paid',
    total_pence: 2500,
    created_at: '2026-12-05T10:00:00Z',
    heard_about: null,
    buy_reason: null,
    channel: null,
    attribution: null,
    ...o,
  })
  const s = summarise(
    [
      order({ channel: 'facebook', attribution: { first: null, last: { source: 'facebook', medium: 'social', campaign: '2026-12', content: 'snow-reel', referrer: null, landing: '/shop', at: null } } }),
      order({ heard_about: 'instagram', status: 'pending', total_pence: 4500 }),
      order({ heard_about: 'word_of_mouth', buy_reason: 'A present for my dad', customer_name: 'Ann Smith' }),
      order({ channel: 'facebook', status: 'cancelled' }),
    ],
    [{ id: 'e1', created_at: '2026-12-06T10:00:00Z', product_title: 'Pop, 1967', heard_about: 'facebook', buy_reason: null, channel: 'direct', attribution: null }],
  )
  assert.equal(s.orders, 3)
  assert.equal(s.enquiries, 1)
  assert.equal(s.takenPence, 5000)
  assert.equal(s.pendingPence, 4500)
  assert.equal(s.socialOrders, 2)
  assert.equal(s.socialTakenPence, 2500)
  assert.equal(s.socialShare, 3 / 4)
  assert.equal(s.channels.find((c) => c.channel === 'facebook')?.orders, 1)
  assert.equal(s.channels.find((c) => c.channel === 'facebook')?.enquiries, 1)
  assert.equal(s.channels.find((c) => c.channel === 'said_other')?.orders, 1)
  assert.deepEqual(s.campaigns[0], { campaign: '2026-12', content: 'snow-reel', orders: 1, enquiries: 0, takenPence: 2500 })
  assert.deepEqual(s.reasons[0], { text: 'A present for my dad', who: 'Ann', at: '2026-12-05T10:00:00Z' })
})

test('month ranges roll over the year', () => {
  const r = monthRange('2026-12')
  assert.equal(r?.start, '2026-12-01T00:00:00.000Z')
  assert.equal(r?.end, '2027-01-01T00:00:00.000Z')
  assert.equal(r?.prev, '2026-11')
  assert.equal(r?.next, '2027-01')
  assert.equal(r?.label, 'December 2026')
  assert.equal(monthRange('2026-13'), null)
})
