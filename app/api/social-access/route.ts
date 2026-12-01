import { NextResponse, type NextRequest } from 'next/server'
import {
  SOCIAL_COOKIE,
  SOCIAL_COOKIE_VALUE,
  SOCIAL_MAX_AGE,
  SOCIAL_PASSWORD,
  safeSocialNext,
} from '@/lib/social-access'

// The form on /social-access posts here. A right password sets the cookie
// the middleware looks for and goes on to the plan; a wrong one goes back to
// the form with a note.
export async function POST(request: NextRequest) {
  const form = await request.formData()
  const password = String(form.get('password') ?? '').trim()
  const next = safeSocialNext(String(form.get('next') ?? ''))

  if (password !== SOCIAL_PASSWORD) {
    const back = new URL('/social-access', request.url)
    back.searchParams.set('wrong', '1')
    back.searchParams.set('next', next)
    return NextResponse.redirect(back, 303)
  }

  const res = NextResponse.redirect(new URL(next, request.url), 303)
  res.cookies.set(SOCIAL_COOKIE, SOCIAL_COOKIE_VALUE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SOCIAL_MAX_AGE,
  })
  return res
}
