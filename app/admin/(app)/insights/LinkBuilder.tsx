'use client'

import { useMemo, useState } from 'react'
import { taggedLink } from '@/lib/shop/attribution'

const PLATFORMS = [
  { value: 'facebook', label: 'Facebook' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'linkedin', label: 'LinkedIn' },
]

const PAGES = [
  { value: '/shop', label: 'The shop' },
  { value: '/shop/greeting-card-collection', label: 'Christmas cards' },
  { value: '/shop/pursued-by-bulldozers-special-edition', label: 'The book, in the shop' },
  { value: '/book', label: 'About the book' },
  { value: '/gallery', label: 'The gallery' },
  { value: '/', label: 'Home page' },
]

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)

// Makes the link to put in a post, so every sale it brings is credited to
// that post. Paste it as the link in the post or the bio.
export function LinkBuilder({ campaign }: { campaign: string }) {
  const [platform, setPlatform] = useState('facebook')
  const [page, setPage] = useState('/shop')
  const [custom, setCustom] = useState('')
  const [post, setPost] = useState('')
  const [copied, setCopied] = useState(false)

  const link = useMemo(() => {
    const path = custom.trim() ? new URL(custom.trim(), 'https://www.charlierogers.art').pathname : page
    return taggedLink(path, { source: platform, campaign, content: slug(post) || undefined })
  }, [platform, page, custom, post, campaign])

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="lb-platform" className="input-label">
            Posting on
          </label>
          <select id="lb-platform" value={platform} onChange={(e) => setPlatform(e.target.value)} className="input">
            {PLATFORMS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="lb-page" className="input-label">
            Linking to
          </label>
          <select id="lb-page" value={page} onChange={(e) => setPage(e.target.value)} className="input">
            {PAGES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="lb-post" className="input-label">
            Which post
          </label>
          <input id="lb-post" value={post} onChange={(e) => setPost(e.target.value)} placeholder="snow reel" className="input" />
        </div>
      </div>
      <div>
        <label htmlFor="lb-custom" className="input-label">
          Or paste any page on the site
          <span className="ml-2 normal-case tracking-normal text-ink-mute">optional</span>
        </label>
        <input id="lb-custom" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="https://www.charlierogers.art/shop/pop-1967" className="input" />
      </div>
      <div className="flex flex-wrap items-center gap-3 border border-rule bg-paper-warm p-3">
        <code className="min-w-0 flex-1 break-all font-sans text-small text-ink">{link}</code>
        <button
          type="button"
          className="btn-admin"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link)
              setCopied(true)
              setTimeout(() => setCopied(false), 2000)
            } catch {
              setCopied(false)
            }
          }}
        >
          {copied ? 'Copied' : 'Copy link'}
        </button>
      </div>
    </div>
  )
}
