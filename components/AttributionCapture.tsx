'use client'

import { useEffect } from 'react'
import { touchFromVisit, type Attribution, type Touch } from '@/lib/shop/attribution'

// Remembers where this visitor first came from, and where they most recently
// came from, so an order or enquiry placed days later can still be credited
// to the Facebook post or reel that brought them. See lib/shop/attribution.ts.
//
// Kept in this browser only (localStorage), for 90 days, and sent only with a
// form the visitor chooses to submit. No cookie, nothing sent on page views.

const KEY = 'cr-attribution'
const DAYS = 90

interface Stored extends Attribution {
  savedAt: string
}

export function readStoredAttribution(): Attribution {
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return { first: null, last: null }
    const s = JSON.parse(raw) as Stored
    if (Date.now() - Date.parse(s.savedAt) > DAYS * 864e5) {
      window.localStorage.removeItem(KEY)
      return { first: null, last: null }
    }
    return { first: s.first ?? null, last: s.last ?? null }
  } catch {
    return { first: null, last: null }
  }
}

function store(first: Touch | null, last: Touch | null) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ first, last, savedAt: new Date().toISOString() } satisfies Stored))
  } catch {
    // Private browsing or storage turned off: the question on the form still works.
  }
}

export function AttributionCapture() {
  useEffect(() => {
    const touch = touchFromVisit(window.location.href, document.referrer, new Date())
    if (!touch) return
    const prev = readStoredAttribution()
    store(prev.first ?? touch, touch)
  }, [])
  return null
}
