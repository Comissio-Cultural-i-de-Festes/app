import { useState } from 'react'

import { eventTitle, titleIsHidden } from '@/features/event/title'
import { APP_TIME_ZONE, formatTime } from '@/i18n/format'
import { INTL_LOCALE, type Locale } from '@/i18n/locales'
import { SkeletonBar } from '@/ui/Skeleton/Skeleton'

/**
 * The member's cover and the junta's preview share the artwork and text
 * layout. The member screen supplies navigation around it.
 */
const HERO_COPY = 'relative min-h-[86px] px-[var(--ds-gutter)] pt-8 pb-6'

export function HomeHero({
  title,
  start,
  locale,
  coverUrl,
  hasCover = coverUrl !== null,
}: {
  readonly title: string | null
  readonly start: Date | null
  readonly locale: Locale
  readonly coverUrl: string | null
  readonly hasCover?: boolean
}) {
  const hidden = titleIsHidden(title)
  const [failed, setFailed] = useState<string>()
  const showCover = !hidden && hasCover && failed !== coverUrl
  const date =
    start &&
    new Intl.DateTimeFormat(INTL_LOCALE[locale], {
      weekday: 'short',
      day: 'numeric',
      month: 'long',
      timeZone: APP_TIME_ZONE,
    }).format(start)

  return (
    <div>
      {showCover ? (
        <div className="h-[min(49vw,25svh,210px)] bg-surface-1 [@media(max-height:650px)]:h-[min(49vw,19svh)]">
          {coverUrl && (
            <img
              src={coverUrl}
              alt=""
              className="size-full object-cover"
              decoding="async"
              onError={() => setFailed(coverUrl)}
            />
          )}
        </div>
      ) : null}
      <div
        className={
          HERO_COPY +
          (hidden
            ? ' text-unknown'
            : showCover
              ? ' bg-on-brand text-app'
              : ' bg-brand-cta text-on-brand')
        }
      >
        {start && (
          <p className="flex flex-wrap justify-between gap-3 border-b pb-5 text-sm font-bold">
            <span className="first-letter:uppercase">{date}</span>
            <span className="tabular">{formatTime(start, locale)}</span>
          </p>
        )}
        <h1
          className={
            'display mt-5 [overflow-wrap:anywhere] [text-wrap:balance] ' +
            (hidden
              ? 'text-d-md text-fg-muted'
              : title && title.length > 32
                ? 'text-[clamp(1.75rem,9vw,2.375rem)]'
                : showCover
                  ? 'text-[clamp(2rem,14vw,3.75rem)]'
                  : 'text-[clamp(2.25rem,15vw,4.25rem)]')
          }
        >
          {hidden ? eventTitle(title) : title}
        </h1>
      </div>
    </div>
  )
}

export function HomeHeroSkeleton() {
  return (
    <div className={HERO_COPY}>
      <SkeletonBar w="w-[38%]" h="h-[11px]" />
      <SkeletonBar w="w-[80%]" h="h-[34px]" className="mt-4" />
    </div>
  )
}
