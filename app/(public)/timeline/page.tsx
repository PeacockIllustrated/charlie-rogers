import type { Metadata } from 'next'
import { SectionHeading } from '@/components/SectionHeading'
import { Eyebrow } from '@/components/Eyebrow'
import { BookCallout } from '@/components/BookCallout'
import { Reveal } from '@/components/timeline/Reveal'
import { ProgressTrack } from '@/components/timeline/ProgressTrack'
import { TrackFallback } from '@/components/timeline/TrackFallback'
import {
  timelineEras,
  eventsByEra,
  kindLabels,
  kindDotClass,
  type TimelineEvent,
  type TimelineEventKind,
} from '@/lib/content/timeline'

export const metadata: Metadata = {
  title: 'Timeline',
  description:
    'The life of Charlie Rogers in four chapters, from a Gateshead childhood to the Royal Academy and the campaign for his legacy.',
  alternates: { canonical: '/timeline' },
}

const kindOrder: TimelineEventKind[] = ['life', 'work', 'family', 'exhibition']

function Marker({ event }: { event: TimelineEvent }) {
  // Solid square node sitting on the spine. Pivotal moments are larger and red.
  const size = event.pivotal ? 'h-3.5 w-3.5 -left-[7px] top-[1.6rem]' : 'h-2.5 w-2.5 -left-[5px] top-[1.75rem]'
  const colour = event.pivotal ? 'bg-bensham' : kindDotClass[event.kind]
  return <span className={`absolute ${size} ${colour}`} aria-hidden="true" />
}

function Event({ event }: { event: TimelineEvent }) {
  return (
    // Reveal renders the list item and fades it up as it scrolls into view.
    // Its children are server rendered; see components/timeline/Reveal.tsx.
    <Reveal
      as="li"
      className="grid grid-cols-[3.5rem_1fr] gap-x-4 sm:grid-cols-[4.5rem_1fr] sm:gap-x-6"
    >
      <div className="pt-6 text-right">
        <span className="font-sans text-small tabular-nums text-ink-mute">
          {event.year}
        </span>
      </div>

      <div className="relative border-l border-rule pb-6 pl-6 sm:pl-8">
        <Marker event={event} />
        {/* Each moment is a card hung off the spine; pivotal ones carry the
            red edge the site uses for the race. */}
        <div
          className={`max-w-[44rem] border border-rule bg-paper p-5 sm:p-6 ${
            event.pivotal ? 'border-t-2 border-t-bensham' : ''
          }`}
        >

        <h3
          className={`font-serif ${
            event.pivotal ? 'text-h3 text-bensham' : 'text-h4'
          }`}
        >
          {event.title}
        </h3>

        {event.body && (
          <p className="mt-2 max-w-reading font-serif text-body text-ink-soft">
            {event.body}
          </p>
        )}

        {event.image && (
          <figure className="mt-5 max-w-md">
            <div className="border border-rule bg-mount p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={event.image}
                alt={event.imageAlt ?? event.title}
                loading="lazy"
                className="block h-auto w-full"
              />
            </div>
            {event.imageCaption && (
              <figcaption className="mt-2 font-sans text-xs uppercase tracking-eyebrow text-ink-mute">
                {event.imageCaption}
              </figcaption>
            )}
          </figure>
        )}

        {event.quote && (
          <figure className="mt-5 max-w-reading border-l-2 border-bensham pl-4">
            <blockquote className="font-serif italic text-body-lg text-ink">
              {event.quote.text}
            </blockquote>
            <figcaption className="mt-2 font-sans text-xs uppercase tracking-eyebrow text-ink-mute">
              {event.quote.source}
            </figcaption>
          </figure>
        )}
        </div>
      </div>
    </Reveal>
  )
}

export default function TimelinePage() {
  return (
    // timeline-page scopes the motion rules in globals.css to this page.
    <div className="timeline-page">
      <div className="mx-auto max-w-content px-6 pt-12">
        <SectionHeading
          as="h1"
          eyebrow="Charlie Rogers"
          title="Timeline"
          intro="Fifty-six years of painting, told in four chapters: the life before the brush, the lucky break that started it, the working years, and the legacy still being written."
        />

        <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-3 border-t border-rule pt-6">
          {kindOrder.map((kind) => (
            <div key={kind} className="flex items-center gap-2">
              <span
                className={`inline-block h-2 w-2 ${kindDotClass[kind]}`}
                aria-hidden="true"
              />
              <dt className="font-sans text-xs uppercase tracking-eyebrow text-ink-soft">
                {kindLabels[kind]}
              </dt>
            </div>
          ))}
        </dl>
      </div>

      {/* Era jump navigation. Anchor links, no JavaScript. Sticky from sm up,
          sitting just below the site header. */}
      <nav
        aria-label="Jump to an era"
        className="mt-8 border-y border-rule bg-paper sm:sticky sm:top-16 sm:z-30"
      >
        <div className="mx-auto max-w-content px-6 py-3 flex flex-wrap gap-x-6 gap-y-2">
          {timelineEras.map((era) => (
            <a
              key={era.slug}
              href={`#${era.slug}`}
              className="font-sans text-xs uppercase tracking-eyebrow text-ink-soft transition-colors duration-200 ease-out hover:text-bensham"
            >
              {era.label}
            </a>
          ))}
        </div>
      </nav>

      <div>
        {timelineEras.map((era, i) => {
          const events = eventsByEra(era.slug)
          if (events.length === 0) return null
          // Eras alternate between the page and a full-width warm panel.
          return (
            <section
              key={era.slug}
              id={era.slug}
              className={`scroll-mt-32 ${i % 2 ? 'border-y border-rule bg-paper-warm' : ''}`}
            >
              {/* On a wide screen the era's title holds the left of the page
                  while its moments run down the right, so the cards no longer
                  leave half the page empty. */}
              <div className="mx-auto max-w-content px-6 pb-8 pt-14 lg:grid lg:grid-cols-12 lg:gap-x-12 lg:pb-14">
              <Reveal as="header" className="max-w-reading lg:sticky lg:top-40 lg:col-span-4 lg:self-start">
                <Eyebrow>{era.range}</Eyebrow>
                <h2 className="mt-3 font-serif text-h2">{era.label}</h2>
                <p className="mt-3 font-serif text-body-lg text-ink-soft">
                  {era.blurb}
                </p>
              </Reveal>

              {/* The wrapper positions the progress track over the hairline
                  rule the entries draw. It sits outside the list because only
                  list items belong inside an ol, and before it so that the
                  entry markers paint on top of it. */}
              <div className="relative mt-8 lg:col-span-8 lg:mt-0">
                <ProgressTrack steps={events.length} />
                <ol>
                  {events.map((event) => (
                    <Event key={`${event.year}-${event.title}`} event={event} />
                  ))}
                </ol>
              </div>
              </div>
            </section>
          )
        })}

        <div className="mx-auto max-w-content px-6 pb-4 pt-4">
          <BookCallout text="The full chronology, year by year, is in the book." />
        </div>

        {/* Renders nothing. Only runs in browsers without CSS scroll-driven
            animations, where it drives the progress tracks instead. */}
        <TrackFallback />
      </div>
    </div>
  )
}
