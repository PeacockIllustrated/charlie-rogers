// The December 2026 social media plan for Brian lives as static files in
// public/social and is served at /social. Tom asked for a single shared,
// hardcoded password ("charlie-social") rather than accounts: it keeps the
// plan off search engines and away from casual visitors while Brian reviews
// it. It is not real security. The files are also in the public repository,
// so nothing secret belongs in public/social.
export const SOCIAL_PASSWORD = 'charlie-social'
export const SOCIAL_COOKIE = 'cr_social'
// The cookie only says "this browser has entered the password". A fixed value
// is enough for a shared password; changing it signs everyone out.
export const SOCIAL_COOKIE_VALUE = 'dec-2026-v1'
export const SOCIAL_MAX_AGE = 60 * 60 * 24 * 60 // 60 days

export function isSocialPath(pathname: string): boolean {
  return pathname === '/social' || pathname.startsWith('/social/')
}

// Only ever send someone back inside /social after they sign in.
export function safeSocialNext(next: string | null | undefined): string {
  if (!next || !isSocialPath(next) || next.startsWith('//')) return '/social'
  return next
}
