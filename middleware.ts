import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import { SOCIAL_COOKIE, SOCIAL_COOKIE_VALUE, isSocialPath } from '@/lib/social-access'

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  // The social media plan in public/social: every file behind the shared
  // password, not just the page, so the reels and pictures cannot be opened
  // directly either.
  if (isSocialPath(pathname)) {
    if (request.cookies.get(SOCIAL_COOKIE)?.value === SOCIAL_COOKIE_VALUE) {
      const res = NextResponse.next()
      res.headers.set('X-Robots-Tag', 'noindex, nofollow')
      res.headers.set('Cache-Control', 'private, no-store')
      return res
    }
    const to = request.nextUrl.clone()
    to.pathname = '/social-access'
    to.search = ''
    to.searchParams.set('next', pathname)
    return NextResponse.redirect(to)
  }
  return updateSession(request)
}

export const config = {
  // Run on admin and shop routes (where auth/session matter), and on the
  // password-protected social plan. Skips static assets and the public
  // archive pages, which need no session.
  matcher: ['/admin/:path*', '/shop/:path*', '/api/admin/:path*', '/social', '/social/:path*'],
}
