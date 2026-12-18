import { useTranslation } from 'react-i18next'

import { eventTitle, titleIsHidden } from '@/features/event/title'
import {
  daysUntil,
  formatDayNumber,
  formatMonthShort,
  formatTime,
  formatWeekdayLong,
} from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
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
  const { t } = useTranslation()
  const hidden = titleIsHidden(title)
  const showCover = !hidden && hasCover

  return (
    <div
      className={
        'relative flex flex-col justify-end ' +
        (showCover ? 'min-h-[260px] bg-surface-1' : 'bg-app')
      }
    >
      {!showCover || coverUrl === null ? null : (
        <img
          src={coverUrl}
          alt=""
          className="absolute inset-0 size-full object-cover"
          decoding="async"
        />
      )}

      {/* The backing moves with the copy, so it protects every line even
          when a longer title makes the hero taller than its cover. */}
      <div className={HERO_COPY + (showCover ? ' bg-app/90' : '')}>
        {start === null ? null : (
          <p className={`eyebrow ${hidden ? 'text-unknown' : 'text-brand-accent'}`}>
            {whenLabel(start, locale, t)}
          </p>
        )}
        {/* En gris perquè els interrogants no competeixin amb la data,
            que aquí és l'única cosa que es coneix. */}
        <h1
          className={
            'display mt-4 text-d-md [overflow-wrap:break-word] [text-wrap:balance] ' +
            (hidden ? 'tracking-[0.02em] text-fg-muted' : 'text-fg')
          }
        >
          {eventTitle(title)}
        </h1>
      </div>
    </div>
  )
}

type Translate = ReturnType<typeof useTranslation>['t']

/** "Aquest divendres · 21:00", and what it becomes when the day is further off. */
function whenLabel(start: Date, locale: Locale, t: Translate): string {
  const days = daysUntil(start)
  const time = formatTime(start, locale)

  const when =
    days < 0
      ? t('home.when.now')
      : days === 0
        ? t('time.today')
        : days === 1
          ? t('time.tomorrow')
          : days < 7
            ? t('home.when.thisWeekday', { weekday: formatWeekdayLong(start, locale) })
            : `${formatDayNumber(start, locale)} ${formatMonthShort(start, locale)}`

  return t('home.when.withTime', { when, time })
}

export function HomeHeroSkeleton() {
  return (
    <div className={HERO_COPY}>
      <SkeletonBar w="w-[38%]" h="h-[11px]" />
      <SkeletonBar w="w-[80%]" h="h-[34px]" className="mt-4" />
    </div>
  )
}
