import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { formatDayMonth, formatTime } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import type { EventRow } from '@/lib/schema'

import { addToCalendar } from './addToCalendar'
import { wasAdded } from './icsStore'
import { CalendarIcon } from './icons'
import { endsOnOtherDay } from './interval'
import { titleIsHidden } from './title'
import { Chevron } from '@/ui/Chevron/Chevron'
import { ROW } from '@/ui/Row/Row'

/**
 * Es proposa just després del sí, amb els controls a sobre, i després queda com a fila
 * fixa. «No, gràcies» és per sempre. Sense títol revelat no n'hi ha.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

/**
 * No es pot llegir el calendari del telèfon: només se sap que s'ha baixat el fitxer.
 * «Torna-hi» no duplica (mateix UID).
 */
export function CalendarRow({ event }: { readonly event: EventRow }) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const [added, setAdded] = useState(() => wasAdded(event.id))
  const [failed, setFailed] = useState(false)

  if (titleIsHidden(event.titulo)) return null

  const starts = new Date(event.starts_at)
  const ends = event.ends_at === null ? null : new Date(event.ends_at)
  const dayTime = (d: Date) => `${formatDayMonth(d, locale)}, ${formatTime(d, locale)}`
  const when =
    ends === null
      ? dayTime(starts)
      : endsOnOtherDay(starts, ends)
        ? t('event.calendar.fromToDays', { from: dayTime(starts), to: dayTime(ends) })
        : t('event.calendar.fromTo', {
            day: formatDayMonth(starts, locale),
            from: formatTime(starts, locale),
            to: formatTime(ends, locale),
          })

  const go = () => {
    if (addToCalendar(event)) {
      setAdded(true)
      setFailed(false)
    } else {
      setFailed(true)
    }
  }

  return (
    <section className={`pt-9 ${GUTTER}`}>
      {added ? (
        <div className="flex min-h-[56px] w-full items-center justify-between gap-6 border border-surface-8 bg-[var(--ds-bg-paid)] p-7">
          <span className="flex min-w-0 items-center gap-6">
            <span
              aria-hidden="true"
              className="grid size-[26px] flex-none place-items-center rounded-full bg-success text-sm font-extrabold text-app"
            >
              ✓
            </span>
            <span className="min-w-0">
              <span className="block text-base font-bold text-fg">
                {t('event.calendar.isThere')}
              </span>
              <span className="mt-[2px] block text-sm-lo text-fg-muted [text-wrap:pretty]">
                {when}
              </span>
            </span>
          </span>
          <button
            type="button"
            onClick={go}
            className="flex min-h-[44px] flex-none items-center px-2 font-body text-md font-bold text-fg-muted [text-wrap:balance]"
          >
            {t('event.calendar.again')}
          </button>
        </div>
      ) : (
        <button type="button" onClick={go} className={`${ROW} min-h-[56px] w-full text-left`}>
          <span className="flex min-w-0 flex-1 items-center gap-6">
            <CalendarIcon className="flex-none text-brand-accent" />
            <span className="text-base font-bold text-fg [text-wrap:balance]">
              {t('event.calendar.add')}
            </span>
          </span>
          <Chevron />
        </button>
      )}

      {/* Per què hi ha un «Torna-hi» en comptes d'un ✓ i prou. La frase és
          per a qui es pregunti si l'app s'ha equivocat. */}
      {added ? (
        <p className="mt-6 text-sm-lo leading-[1.4] text-fg-muted-lo [text-wrap:pretty]">
          {t('event.calendar.cannotRead')}
        </p>
      ) : null}

      {failed ? (
        <p role="alert" className="mt-4 text-md font-bold text-error [text-wrap:pretty]">
          {t('event.calendar.failed')}
        </p>
      ) : null}
    </section>
  )
}
