import type { ReactNode, Ref } from 'react'
import { useTranslation } from 'react-i18next'

import type { EventPhase } from './phase'

/**
 * The parts of the event detail that only draw.
 *
 * They live apart from the screen because the junta's preview shows the same
 * thing from unsaved form values, and the alternative — reusing the screen —
 * is impossible: it takes no props at all and hangs off four queries and the
 * route parameter.
 *
 * Nothing in here fetches, and nothing in here knows where it is mounted.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

export function EventHeading({
  title,
  hasCover,
  plain,
  headingRef,
  children,
}: {
  readonly title: string
  readonly hasCover: boolean
  readonly plain: boolean
  readonly headingRef?: Ref<HTMLHeadingElement>
  readonly children?: ReactNode
}) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-x-6 py-7 ${GUTTER} ${plain ? 'text-fg' : hasCover ? 'bg-on-brand text-app' : 'bg-brand-cta text-on-brand'}`}
    >
      <h1
        ref={headingRef}
        className={`display min-w-0 [overflow-wrap:anywhere] [text-wrap:balance] ${plain || title.length > 32 ? 'text-[clamp(1.75rem,9vw,2.375rem)]' : 'text-[clamp(2rem,14vw,3.75rem)]'}`}
      >
        {title}
      </h1>
      {children}
    </div>
  )
}

export function Cover({
  coverUrl,
  hasCover = coverUrl !== null,
  phase,
  corner,
}: {
  readonly coverUrl: string | null
  /** Reserves the photo space while the member view waits for a signed URL. */
  readonly hasCover?: boolean
  readonly phase: EventPhase
  /**
   * Top-left affordance. The screen puts a back link here and the junta's
   * preview puts a close button — hardcoding either one is what kept this
   * component welded to the route it was written for.
   */
  readonly corner: ReactNode
}) {
  const { t } = useTranslation()

  return (
    <div className="bg-app">
      <div
        className={`relative flex items-center justify-between gap-6 pb-3 pt-[max(calc(var(--ds-safe-top)+4px),12px)] ${GUTTER}`}
      >
        <div className="flex-none">{corner}</div>
        {phase === 'over' ? (
          <p className="rounded-xs bg-[var(--ds-badge-past-bg)] px-4 py-2 text-2xs font-extrabold tracking-[0.1em] text-[var(--ds-badge-past-fg)] uppercase">
            {t('event.past')}
          </p>
        ) : null}
        {/* El mateix punt verd que «Qui hi ha ara dins» i el vel fosc fan
            llegible l'estat sobre qualsevol portada. */}
        {phase === 'live' ? (
          <p className="flex items-center gap-3 rounded-xs bg-[oklch(0.15_0.012_25/0.7)] px-4 py-2 text-2xs font-extrabold tracking-[0.1em] text-success uppercase backdrop-blur-[6px]">
            <span aria-hidden="true" className="size-[7px] flex-none rounded-full bg-success" />
            {t('event.live')}
          </p>
        ) : null}
      </div>
      {hasCover ? (
        <div className="h-[min(42vw,22svh,180px)] bg-surface-1">
          {coverUrl && (
            <img src={coverUrl} alt="" className="size-full object-cover" decoding="async" />
          )}
        </div>
      ) : null}
    </div>
  )
}

export function Fact({
  label,
  value,
  unknown = false,
}: {
  readonly label: string
  readonly value: string
  /**
   * El valor és un «encara no se sap» i no un fet.
   *
   * En violeta, com tot el que la revelació tapa, i no en gris: un «Encara no»
   * del mateix color que una adreça es llegeix com si fos l'adreça.
   */
  readonly unknown?: boolean
}) {
  return (
    <div className="flex gap-6 py-1">
      <p className="w-[64px] flex-none text-2xs font-extrabold tracking-[0.08em] text-fg-dim uppercase">
        {label}
      </p>
      <p
        className={
          'min-w-0 flex-1 text-base [overflow-wrap:anywhere] [text-wrap:pretty] ' +
          (unknown ? 'text-unknown' : 'text-fg-secondary')
        }
      >
        {value}
      </p>
    </div>
  )
}

export function Places({
  closed = false,
  total,
  puntos,
  left,
  going,
  phase,
  waiting,
}: {
  /** Places the event has, or null when it has no cap. */
  readonly total: number | null
  readonly puntos: number
  readonly left: number | null
  readonly going: number
  /**
   * En curs es pinta com acabada —qui hi és i els punts— i no com abans: les
   * places que queden ja no les pot agafar ningú. Només canvia el temps del
   * verb.
   */
  readonly phase: EventPhase
  readonly waiting: number
  /** El perfil diu que no és actiu: només es pinta el que no surt de les assistències. */
  readonly closed?: boolean
}) {
  const { t } = useTranslation()

  // Les places i els punts són de l'esdeveniment i es llegeixen sempre; el que
  // no es pot saber és quanta gent hi va, i d'aquí en surten `left`, `going` i la
  // cua.
  const started = phase !== 'upcoming'

  if (closed) {
    if (started) {
      return (
        <section className={`pt-6 ${GUTTER}`}>
          <p className="tabular text-d-sm leading-none font-bold text-brand-accent">+{puntos}</p>
          <p className="mt-2 text-sm font-bold text-fg-muted">{t('event.pointsForComing')}</p>
        </section>
      )
    }
    if (total === null) return null
    return (
      <section className={`pt-6 ${GUTTER}`}>
        <p className="text-md font-bold text-fg-muted">{t('home.places.total', { total })}</p>
      </section>
    )
  }

  if (started) {
    return (
      <section className={`flex items-end gap-9 pt-6 ${GUTTER}`}>
        <div>
          <p className="tabular text-d-lg leading-none font-bold">{going}</p>
          <p className="mt-2 text-sm font-bold text-fg-muted">
            {t(phase === 'live' ? 'event.areThere' : 'event.wereThere')}
          </p>
        </div>
        <div>
          <p className="tabular text-d-sm leading-none font-bold text-brand-accent">+{puntos}</p>
          <p className="mt-2 text-sm font-bold text-fg-muted">{t('event.pointsForComing')}</p>
        </div>
      </section>
    )
  }

  if (left === null) return null

  // The last place is not the twentieth place. The prototype gives it its own
  // state — amber, "Corre.", and a line saying it will not last — because the
  // number is the whole reason somebody opens this screen twice in an evening.
  const urgent = left === 1

  return (
    <section className={`pt-6 ${GUTTER}`}>
      <p
        className={
          'tabular text-d-sm leading-none font-bold ' +
          (left === 0 || urgent ? 'text-[var(--ds-warning-deep)]' : '')
        }
      >
        {/* "Ple del tot" here and "Ple" on the home hero are deliberately
            different strings: this one is a whole screen about one event and
            it can afford the emphasis. Not a duplicate to collapse. */}
        {left === 0 ? t('event.full') : t('home.places.left', { count: left })}
      </p>
      <p className="mt-4 text-sm font-bold text-fg-muted [text-wrap:pretty]">
        {left === 0
          ? waiting > 0
            ? t('event.fullWithQueue', { count: waiting })
            : t('event.fullNoQueue')
          : urgent
            ? t('event.lastOne', { total })
            : t('home.places.of', { total })}
      </p>
      {urgent ? (
        <p className="mt-3 text-sm text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
          {t('event.lastOneSub')}
        </p>
      ) : null}
    </section>
  )
}
