import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { mascot } from '@/config/mascot'
import type { Face } from '@/features/home/summary'
import { peopleLine } from '@/features/home/movementLine'
import { useUserId } from '@/features/session/useUserId'
import { formatTime } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import type { EventRow } from '@/lib/schema'
import { Cares } from '@/ui/Avatar/Cares'
import { Titol } from '@/ui/Cartell/Titol'
import { tintaDe } from '@/ui/Cartell/tinta'
import { Sheet, SheetClose } from '@/ui/Sheet/Sheet'

import { addToCalendar } from './addToCalendar'
import { diaDeCartell } from './cartell'
import { facesNames, useFaceNames } from './names'
import { eventTitle } from './title'
import { useShareEvent } from './useShareEvent'

/**
 * El tros de cartell que t'emportes: ets dins.
 *
 * UN DELS TRES MOMENTS que l'app s'atura a celebrar, amb la insígnia nova i la
 * revelació. Només surt quan el servidor ha dit que sí a aquesta persona, i
 * mentre mira la pantalla: ni en obrir l'app l'endemà, ni si el que ha contestat
 * és que hi ha cua (`Resposta`).
 *
 * I FA FEINA. El que ve just després de dir que sí és apuntar-s'ho i dir-ho a
 * algú, i són els dos botons. Abans la confirmació era una caixa grisa i el
 * calendari, una proposta més avall que gairebé ningú no trobava.
 */
export default function Resguard({
  event,
  faces,
  going,
  onClose,
}: {
  readonly event: EventRow
  readonly faces: readonly Face[]
  /** Quanta gent hi va, amb tu a dins. */
  readonly going: number
  readonly onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const { copied, share } = useShareEvent(event)
  const [calendar, setCalendar] = useState<'idle' | 'done' | 'failed'>('idle')
  const others = going - 1
  const userId = useUserId()
  const altres = faces.filter((face) => face.user_id !== userId)
  const names = useFaceNames(altres)
  const noms = facesNames(altres, names.data)

  return (
    <Sheet label={t('resguard.title')} onClose={onClose} skin="bare">
      <div data-tinta={tintaDe(event.tipo) === 'negre' ? 'negre' : 'vermell'} className="resguard">
        {mascot === null ? null : (
          <span aria-hidden="true" data-motion-moment="stamp" className="resguard-cara">
            <img src={mascot.src} alt="" width={mascot.width} height={mascot.height} />
          </span>
        )}
        <p className="display mb-5 pr-[136px] text-d-xs">
          {diaDeCartell(new Date(event.starts_at), locale)},{' '}
          {formatTime(new Date(event.starts_at), locale)}
        </p>
        <div className={mascot === null ? '' : 'pr-[136px]'}>
          <div className="@container">
            <Titol as="h2" text={t('resguard.title')} alt={0.9} linies={2} />
          </div>
        </div>
        <p className="display mt-6 text-d-sm [overflow-wrap:anywhere]">
          {eventTitle(event.titulo)}
          {event.ubicacion === null ? null : (
            <>
              <br />
              {event.ubicacion}
            </>
          )}
        </p>
        <div className="mt-8 flex items-center gap-6">
          <Cares faces={faces} size={36} className="flex-none" />
          <p className="text-base leading-[1.35] font-semibold [text-wrap:pretty]">
            {others === 0
              ? t('resguard.first')
              : noms.length === 0
                ? t('resguard.with', { count: others })
                : t('resguard.names', { people: peopleLine(noms, others, t) })}
          </p>
        </div>

        <div className="mt-9 grid grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => {
              setCalendar(addToCalendar(event) ? 'done' : 'failed')
            }}
            className="min-h-[54px] bg-on-brand px-5 text-lg font-bold text-[var(--paper)] [text-wrap:balance]"
          >
            {calendar === 'done' ? t('event.calendar.isThere') : t('resguard.calendar')}
          </button>
          <button
            type="button"
            onClick={share}
            className="min-h-[54px] px-5 text-lg font-bold shadow-[inset_0_0_0_2px_currentColor] [text-wrap:balance]"
          >
            {copied ? t('event.shared') : t('resguard.tell')}
          </button>
        </div>
        <p role="status" className="text-md font-semibold [text-wrap:pretty]">
          {calendar === 'failed' ? (
            <span className="mt-5 block">{t('event.calendar.failed')}</span>
          ) : null}
        </p>
        <SheetClose
          onClose={onClose}
          className="mt-4 min-h-[44px] text-lg font-bold underline decoration-2 underline-offset-4"
        >
          {t('resguard.back')}
        </SheetClose>
      </div>
    </Sheet>
  )
}
