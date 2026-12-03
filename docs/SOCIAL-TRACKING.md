# Proving what social media sells

Brian agreed monthly social media management in December 2026. This is how
the site shows which posts bring in orders and enquiries. Three pieces, each
covering the others' blind spots.

## 1. Tagged links in every post

Every link in a post or bio carries tags, so the visit is credited to it:

```
https://www.charlierogers.art/shop?utm_source=facebook&utm_medium=social&utm_campaign=2026-12&utm_content=snow-reel
```

- `utm_source`: the platform, always one of `facebook`, `instagram`, `tiktok`, `linkedin`.
- `utm_medium`: always `social`.
- `utm_campaign`: the month, `2026-12`, or a named push such as `documentary-preview`.
- `utm_content`: the post, short and in lower case with hyphens, such as `snow-reel`.

Admin, Insights has a link maker that builds these. Untagged clicks still
count when the platform passes itself along (Facebook's `fbclid`, the
`l.facebook.com` and `l.instagram.com` redirectors), but in-app browsers
often strip that, so tag every link.

The site remembers the first and the latest tagged visit in the visitor's
browser for 90 days (`components/AttributionCapture.tsx`, no cookie), and
sends it with any order or enquiry they place. Someone who sees a reel on
Monday and buys on Friday is still credited to the reel.

## 2. Two questions on the checkout and enquiry forms

"How did you hear about Charlie Rogers?" (Facebook, Instagram, TikTok,
LinkedIn, search, word of mouth, the gallery, the book, press, somewhere
else) and "What made you want to buy this?" (enquiry form: "What drew you to
this piece?"). Both optional, so they never cost a sale. They catch what a
browser cannot: word of mouth, a post seen on one phone and bought from
another, the gallery.

Stored on `charlie_orders` and `charlie_enquiries` (`heard_about`,
`buy_reason`, `channel`, `attribution`), migration
`20261203090000_charlie-shop-attribution.sql`. Shown under each order and
enquiry in the admin, and in the shop's notification emails.

## 3. Visits: Vercel Web Analytics

Counts visits, pages, referring sites and the same utm tags, without cookies
(so no consent banner). Turned on in the Vercel dashboard: charlie-rogers,
Analytics, Enable. The script is already on every public page (production
only) and starts counting once it is enabled.

## The monthly report

Admin, Insights, one month at a time: sales taken, orders, enquiries, the
share brought in by social, a table by source, a table by post, what
customers said, and their own words about why they bought. Together with
Vercel Analytics' visits by source, that is the month's report for Brian:
how many people the posts sent, and what they bought.
