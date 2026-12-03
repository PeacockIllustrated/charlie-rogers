import Script from 'next/script'
import { Header } from '@/components/Header'
import { Footer } from '@/components/Footer'
import { BasketProvider } from '@/components/shop/BasketProvider'
import { AttributionCapture } from '@/components/AttributionCapture'

// Public site chrome. Wraps every visitor-facing page with the header and footer,
// and remembers where the visitor came from (AttributionCapture).
// The body is a flex column (set on <body> in the root layout), so main grows to
// push the footer down.
export default function PublicLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <BasketProvider>
      <AttributionCapture />
      <Header />
      <main className="flex-1">{children}</main>
      <Footer />
      {/* Vercel Web Analytics: visits, pages, referrers and utm tags, with no
          cookies, so no consent banner. Public pages only, never the admin.
          Turned on in the Vercel dashboard (charlie-rogers, Analytics); until
          then this file is not served and nothing is counted. */}
      {process.env.VERCEL_ENV === 'production' && <Script src="/_vercel/insights/script.js" strategy="afterInteractive" />}
    </BasketProvider>
  )
}
