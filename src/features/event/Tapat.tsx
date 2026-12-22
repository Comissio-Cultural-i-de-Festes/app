import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { formatDayMonth, formatWeekdayLong } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import type { EventRow } from '@/lib/schema'
import { after, move } from '@/ui/motion'

/**
 * Un pla que encara no es pot dir, i el moment en què es pot.
 *
 * UN CARTELL TAPAT AMB UN FULL. «? ? ?» sobre un fons gris és una dada que
 * falta; un full enganxat amb celo a sobre d'un cartell de debò és una cosa que
 * algú ha tapat a posta, i diu quan el traurà. La data i la pista hi són sempre:
 * la gràcia és no saber què és, no que l'app sembli trencada.
 *
 * A sota no hi ha res per descobrir. El títol no arriba al mòbil fins que
 * l'hora no arriba (`event_title`, migració 44), i el cartell de sota és el paper
 * en blanc: qui miri el codi de la pàgina veu el mateix que tothom.
 */
export function Full({
  event,
  as: As = 'p',
  className = '',
}: {
  readonly event: Pick<EventRow, 'teaser' | 'reveal_at'>
  readonly as?: 'p' | 'h1' | 'h2'
  readonly className?: string
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const when = event.reveal_at === null ? null : new Date(event.reveal_at)

  return (
    <div className={`full ${className}`}>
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

/** El cartell tapat sencer: negre a sota, el full a sobre. */
export function Tapat({
  event,
  as = 'p',
  className = '',
}: {
  readonly event: Pick<EventRow, 'id' | 'teaser' | 'reveal_at'>
  readonly as?: 'p' | 'h1' | 'h2'
  readonly className?: string
}) {
  return (
    <div data-cartell={event.id} data-tinta="negre" className={`tapat ${className}`}>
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
 * El full que cau, una sola vegada i mentre algú mira.
 *
 * Es posa a sobre d'un cartell que ja és sencer a sota: si l'animació no pot
 * córrer —moviment reduït, un navegador vell, l'app en segon pla— el que queda és
 * el pla revelat, que és el que importa. I es recorda en aquest mòbil que ja s'ha
 * vist: destapar-lo cada cop que s'obre l'app seria tornar-lo a tapar.
 */
export function Destapa({ event }: { readonly event: Pick<EventRow, 'id' | 'teaser'> }) {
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
    <div ref={full} aria-hidden="true" className="absolute inset-0 z-[4] origin-[80%_0]">
      <Full event={{ teaser: event.teaser, reveal_at: null }} />
    </div>
  )
}
