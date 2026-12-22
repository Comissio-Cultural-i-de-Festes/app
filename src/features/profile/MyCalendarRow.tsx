import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { downloadIcs, markAdded } from '@/features/event/icsStore'
import { CalendarIcon } from '@/features/event/icons'
import type { CalendarEvent } from '@/lib/ics'

import { useMyEvents } from './useMyEvents'
import { Chevron } from '@/ui/Chevron/Chevron'

/** Baixa un `.ics` amb els sí que vénen i estan revelats. No surt si no hi ha res. */

export function MyCalendarRow({ className = '' }: { readonly className?: string }) {
  const { t } = useTranslation()
  const [failed, setFailed] = useState(false)
  const { events, isPending } = useMyEvents()
  // Cap esquelet: és una fila d'ajustos entre altres files d'ajustos, i una
  // silueta que apareix i desapareix hi faria un salt per una cosa que
  // normalment no hi és.
  if (isPending || events.length === 0) return null

  const calendar: CalendarEvent[] = events.map((e) => ({
    id: e.id,
    titol: e.titulo ?? '',
    startsAt: e.starts_at,
    endsAt: e.ends_at,
    ubicacio: e.ubicacion,
    descripcio: e.descripcion,
  }))

  return (
    <>
      <button
        type="button"
        onClick={() => {
          for (const e of events) markAdded(e.id)
          setFailed(!downloadIcs(calendar, 'les-meves.ics'))
        }}
        className={`flex w-full items-center gap-3 border-b border-surface-4 py-[15px] text-left ${className}`}
      >
        <CalendarIcon size={19} className="flex-none text-brand-accent" />
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold text-fg">
            {t('profile.settings.calendar')}
          </span>
          <span className="mt-[3px] block text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
            {t('profile.settings.calendarSub', { count: events.length })}
          </span>
        </span>
        <Chevron />
      </button>

      {failed ? (
        <p role="alert" className="pt-4 text-md font-bold text-error [text-wrap:pretty]">
          {t('event.calendar.failed')}
        </p>
      ) : null}
    </>
  )
}
