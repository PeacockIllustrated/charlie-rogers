import type { Metadata } from 'next'
import { SectionHeading } from '@/components/SectionHeading'
import { safeSocialNext } from '@/lib/social-access'

export const metadata: Metadata = {
  title: 'Social media plan',
  robots: { index: false, follow: false },
}

// The password page in front of /social, the December social media plan for
// Brian. See lib/social-access.ts.
export default async function SocialAccessPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; wrong?: string }>
}) {
  const { next, wrong } = await searchParams
  return (
    <div className="mx-auto max-w-content px-6 py-12">
      <SectionHeading
        as="h1"
        eyebrow="Private"
        title="Social media plan, December 2026"
        intro="The month of posts, reels and stories for Charlie Rogers, ready to look over. Enter the password you were sent to see it."
      />

      <form method="post" action="/api/social-access" className="mt-10 max-w-sm space-y-4">
        <input type="hidden" name="next" value={safeSocialNext(next)} />
        <div>
          <label htmlFor="password" className="input-label">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            autoFocus
            className="input"
            aria-describedby={wrong ? 'password-wrong' : undefined}
          />
        </div>
        {wrong && (
          <p
            id="password-wrong"
            role="alert"
            className="border border-bensham/30 bg-bensham/5 px-3 py-2 font-sans text-small text-bensham"
          >
            That password is not right. Please check it and try again.
          </p>
        )}
        <button className="inline-block bg-bensham px-4 py-2.5 font-sans text-small font-medium text-paper transition-colors hover:bg-bensham-deep">
          See the plan
        </button>
      </form>
    </div>
  )
}
