import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import type { AttendanceState } from '@/lib/model'
import { formatDayMonth, formatDayNumber, formatTime } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import type { EventRow } from '@/lib/schema'
import { Cartell } from '@/ui/Cartell/Cartell'
import { tintaDe } from '@/ui/Cartell/tinta'
import { motiuDe } from '@/ui/Guarnit/dates'
import type { Gent, Mena } from '@/ui/Guarnit/Guarnit'

import { diaDeCartell, segellDe } from './cartell'
import { endsOnOtherDay } from './interval'
import { eventPhase } from './phase'
import { eventTitle } from './title'

type Pla = Pick<EventRow, 'id' | 'titulo' | 'tipo' | 'starts_at' | 'ends_at'>

/** L'única traducció d'esdeveniment a cartell: paret, fitxa, vol i vista prèvia. */
export function CartellDe({
  event,
  foto = null,
  mine = null,
  left = null,
  now,
  as,
  alt,
  prioritat,
  className,
  gent,
  children,
}: {
  readonly event: Pla
  readonly foto?: string | null
  readonly mine?: AttendanceState | null
  readonly left?: number | null
  readonly now: number
  readonly as?: 'h1' | 'h2' | 'h3'
  readonly alt?: number
  readonly prioritat?: boolean
  readonly className?: string
  /** Amb qui hi ve, el cartell es guarneix. Sense, no: els petits de la paret. */
  readonly gent?: Gent | null
  readonly children?: ReactNode
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const starts = new Date(event.starts_at)
  const ends = event.ends_at === null ? null : new Date(event.ends_at)
  const live = eventPhase(event.starts_at, event.ends_at, now) === 'live'
  const segell = segellDe(mine, live ? null : left)
  const dia = formatDayNumber(starts, locale)
  const com: Mena | null =
    event.tipo === 'fiesta'
      ? { mena: 'cordills', motiu: motiuDe(starts) }
      : event.tipo === 'casa_rural'
        ? { mena: 'masia' }
        : event.tipo === 'actividad'
          ? { mena: 'gomets', dia }
          : null

  return (
    <Cartell
      id={event.id}
      titol={eventTitle(event.titulo)}
      tinta={tintaDe(event.tipo)}
      foto={foto}
      dia={dia}
      esquerra={live ? t('event.live') : diaDeCartell(starts, locale)}
      dreta={
        !live
          ? formatTime(starts, locale)
          : ends === null
            ? null
            : endsOnOtherDay(starts, ends)
              ? t('paret.untilDay', { dia: formatDayMonth(ends, locale) })
              : t('paret.until', { hora: formatTime(ends, locale) })
      }
      segell={segell === null ? null : t(`paret.segell.${segell}`)}
      segellMeu={segell === 'hiVas'}
      guarnit={gent === undefined || com === null ? null : { com, gent, viu: live }}
      {...(as === undefined ? {} : { as })}
      {...(alt === undefined ? {} : { alt })}
      {...(prioritat === undefined ? {} : { prioritat })}
      {...(className === undefined ? {} : { className })}
    >
      {children}
    </Cartell>
  )
}
