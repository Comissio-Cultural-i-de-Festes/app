import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { peopleLine } from '@/features/home/movementLine'
import type { Face } from '@/features/home/summary'
import { formatTime } from '@/i18n/format'
import { INTL_LOCALE, toLocale } from '@/i18n/locales'
import type { AttendanceState } from '@/lib/model'
import type { EventRow } from '@/lib/schema'
import { useBack } from '@/lib/useBack'
import { Cares } from '@/ui/Avatar/Cares'

import { formatPrice } from './api'
import { endsOnOtherDay } from './interval'
import type { EventPhase } from './phase'
import { whenText } from './whenText'

/**
 * Les parts del detall de l'esdeveniment que només dibuixen.
 *
 * Viuen fora de la pantalla perquè la vista prèvia de la junta mostra el mateix
 * a partir de valors de formulari no desats, i l'alternativa (reutilitzar la
 * pantalla) és impossible: no rep cap prop i penja de quatre consultes i del
 * paràmetre de la ruta.
 *
 * Aquí res no fa fetch, i res no sap on està muntat.
 */

/**
 * La fletxa de tornar, a la cantonada del cartell.
 *
 * Enganxada a dalt mentre es baixa: la fitxa no porta capçalera, i amb les tires
 * al lloc de la barra de pestanyes és l'única sortida que es veu.
 */
export function Torna() {
  const { t } = useTranslation()
  const { onClick } = useBack()
  return (
    <div className="sticky top-[var(--ds-sticky-top)] z-20 h-0">
      <Link
        to="/"
        onClick={onClick}
        aria-label={t('actions.back')}
        className="absolute top-[var(--ds-safe-top-min)] left-[var(--ds-gutter)] grid size-[48px] place-items-center bg-[var(--torna,var(--lletra))] text-3xl font-bold text-[var(--torna-lletra,var(--paper))] no-underline"
      >
        <span aria-hidden="true">←</span>
      </Link>
    </div>
  )
}

/** Una llista de fets: la pregunta a l'esquerra i la resposta, gran, a la dreta. */
export function Fets({ children }: { readonly children: ReactNode }) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-9 gap-y-3">
      {children}
    </dl>
  )
}

export function Fact({
  label,
  value,
  frase = false,
  unknown = false,
}: {
  readonly label: string
  readonly value: string
  /** Una frase i no una dada: a la lletra del text, que en majúscules no es llegeix. */
  readonly frase?: boolean
  /**
   * El valor és un «encara no se sap» i no un fet.
   *
   * En violeta, com tot el que la revelació tapa: un «Encara no» del mateix color
   * que una adreça es llegeix com si fos l'adreça.
   */
  readonly unknown?: boolean
}) {
  return (
    <>
      <dt className="text-lg font-bold">{label}</dt>
      <dd
        className={
          'm-0 min-w-0 [overflow-wrap:anywhere] ' +
          (frase
            ? 'text-lg leading-[1.35] font-semibold [text-wrap:pretty]'
            : 'display text-d-sm leading-[1.02]') +
          (unknown ? ' text-fg-muted' : '')
        }
      >
        {value}
      </dd>
    </>
  )
}

/**
 * On, quant i fins quan, que és el que es pregunta al grup.
 *
 * El dia i l'hora no hi són perquè el cartell ja els porta. La fila de quan només
 * surt quan una sola línia no ho diu: una casa rural va d'un dia a un altre.
 */
export function FetsDe({
  event,
}: {
  readonly event: Pick<EventRow, 'starts_at' | 'ends_at' | 'ubicacion' | 'precio_cents'>
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const starts = new Date(event.starts_at)
  const ends = event.ends_at === null ? null : new Date(event.ends_at)

  return (
    <Fets>
      {event.ubicacion === null || event.ubicacion.trim() === '' ? null : (
        <Fact label={t('event.facts.where')} value={event.ubicacion} />
      )}
      <Fact
        label={t('event.facts.price')}
        value={formatPrice(event.precio_cents, INTL_LOCALE[locale]) ?? t('event.facts.free')}
      />
      {ends === null ? null : endsOnOtherDay(starts, ends) ? (
        <Fact label={t('event.facts.when')} value={whenText(starts, ends, locale, t)} frase />
      ) : (
        <Fact label={t('event.facts.ends')} value={formatTime(ends, locale)} />
      )}
    </Fets>
  )
}

/**
 * Qui hi va i si hi queda lloc: les cares, i una frase.
 *
 * ABANS QUE LA DESCRIPCIÓ. Que hi vagi algú que coneixes pesa tant com el que s'hi
 * fa, i a la pantalla era a sota de tot.
 *
 * SENSE PRESSES INVENTADES. L'última plaça deia «Corre. Això no dura ni mitja
 * hora», que l'app no pot saber. Diu que en queda una, que ja és prou.
 */
export function Qui({
  phase,
  faces,
  noms,
  going,
  left,
  total,
  waiting,
  mine = null,
  davant = null,
}: {
  readonly phase: EventPhase
  readonly faces: readonly Face[]
  /** Els de les primeres cares. Buit mentre no se saben. */
  readonly noms: readonly string[]
  readonly going: number
  /** Null quan no hi ha topall, o quan no se sap quanta gent hi va. */
  readonly left: number | null
  readonly total: number | null
  /** Quanta gent hi ha a la cua, o `null` si no se sap. */
  readonly waiting: number | null
  /** Qui ja hi té lloc, o ja és a la cua, no s'hi ha d'apuntar. */
  readonly mine?: AttendanceState | null
  /** Quanta gent té al davant qui és a la cua. */
  readonly davant?: number | null
}) {
  const { t } = useTranslation()
  const cua =
    mine === 'espera'
      ? davant === null || davant < 1
        ? null
        : t('event.queueAhead', { count: davant })
      : mine === 'si' || mine === 'asistio' || mine === 'sollicitat' || waiting === null
        ? null
        : waiting > 0
          ? t('event.fullWithQueue', { count: waiting })
          : t('event.fullNoQueue')
  const parts =
    phase === 'over'
      ? [going === 0 ? null : t('paret.record', { count: going })]
      : phase === 'live'
        ? [going === 0 ? null : `${t('event.whoComes', { count: going })}.`]
        : [
            going === 0
              ? null
              : noms.length === 0
                ? `${t('event.whoComes', { count: going })}.`
                : `${t('event.whoNames', { count: going, people: peopleLine(noms, going, t) })}.`,
            left === null
              ? null
              : left === 0
                ? [`${t('event.full')}.`, cua].filter((p) => p !== null).join(' ')
                : t('event.left', { count: left, total }),
          ]
  const text = parts.filter((p): p is string => p !== null).join(' ')
  if (text === '') return null

  return (
    <div className="flex items-center gap-6">
      <Cares faces={faces} size={36} max={4} className="flex-none" />
      <p className="min-w-0 text-lg leading-[1.35] font-semibold [text-wrap:pretty]">{text}</p>
    </div>
  )
}
