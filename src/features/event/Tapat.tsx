import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { formatDayMonth, formatTime, formatWeekdayLong } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import type { EventRow } from '@/lib/schema'
import { after, move } from '@/ui/motion'

import { diaDeCartell } from './cartell'

/**
 * Un full sobre el cartell, amb data i pista. El títol no arriba al mòbil abans d'hora
 * (`event_title`, migració 44).
 */
export function Full({
  event,
  as: As = 'p',
}: {
  readonly event: Pick<EventRow, 'teaser' | 'reveal_at'>
  readonly as?: 'p' | 'h1' | 'h2'
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const when = event.reveal_at === null ? null : new Date(event.reveal_at)

  return (
    <div className="full">
      <div>
        <As className="full-titol">{t('paret.covered')}</As>
        {when === null ? null : (
          <p>
            {t('paret.uncovers', {
              when: `${formatWeekdayLong(when, locale)} ${formatDayMonth(when, locale)}`,
            })}
          </p>
        )}
      </div>
      {event.teaser === null || event.teaser.trim() === '' ? null : (
        <p>
          <b>{t('paret.clue')}</b> {event.teaser}
        </p>
      )}
    </div>
  )
}

/** El dia i l'hora ja se saben: van al cartell de sota, com a tots. */
function Dades({ startsAt, className = '' }: { startsAt: string; className?: string }) {
  const { i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const quan = new Date(startsAt)
  return (
    <div className={`cartell-dins ${className}`}>
      <p className="cartell-dades">
        <span>{diaDeCartell(quan, locale)}</span>
        <span>{formatTime(quan, locale)}</span>
      </p>
    </div>
  )
}

/** El cartell tapat sencer: negre a sota, el full a sobre. */
export function Tapat({
  event,
  as = 'p',
  className = '',
}: {
  readonly event: Pick<EventRow, 'id' | 'teaser' | 'reveal_at' | 'starts_at'>
  readonly as?: 'p' | 'h1' | 'h2'
  readonly className?: string
}) {
  return (
    <div data-cartell={event.id} data-tinta="negre" className={`tapat ${className}`}>
      <Dades startsAt={event.starts_at} />
      <Full event={event} as={as} />
    </div>
  )
}

const VIST = 'comi.destapat'

function vistos(): readonly string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(VIST) ?? '[]')
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : []
  } catch {
    return []
  }
}

/**
 * El full cau sobre un cartell ja sencer: sense animació queda revelat. Es recorda que
 * s'ha vist.
 */
export function Destapa({
  event,
}: {
  readonly event: Pick<EventRow, 'id' | 'teaser' | 'starts_at'>
}) {
  const [fora, setFora] = useState(() => vistos().includes(event.id))
  const full = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (fora) return
    const node = full.current
    const treu = () => {
      if (document.visibilityState !== 'visible') return
      document.removeEventListener('visibilitychange', treu)
      try {
        localStorage.setItem(VIST, JSON.stringify([...vistos(), event.id].slice(-50)))
      } catch {
        // Sense on recordar-ho, es tornarà a destapar. No fa cap mal.
      }
      after(
        move(
          node,
          [
            { transform: 'none' },
            { transform: 'rotate(6deg) translateY(1.5%)', offset: 0.28 },
            { transform: 'rotate(22deg) translate(8%, 130%)' },
          ],
          // Uns instants tapat abans de caure: qui obre l'app ha de poder veure
          // que ho estava.
          { length: 'expr', leaving: true, delay: 420 },
        ),
        () => {
          setFora(true)
        },
      )
    }
    document.addEventListener('visibilitychange', treu)
    treu()
    return () => {
      document.removeEventListener('visibilitychange', treu)
    }
  }, [event.id, fora])

  if (fora) return null
  return (
    <div
      ref={full}
      aria-hidden="true"
      className="absolute inset-0 z-[4] flex origin-[80%_0] flex-col"
    >
      <Dades startsAt={event.starts_at} className="invisible" />
      <Full event={{ teaser: event.teaser, reveal_at: null }} />
    </div>
  )
}
