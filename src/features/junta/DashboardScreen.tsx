import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { type Bounds, periodBounds } from '@/features/ranking/api'
import { defaultPeriod, usePeriods } from '@/features/ranking/useRanking'
import { formatDayMonth, formatSigned } from '@/i18n/format'
import { INTL_LOCALE, toLocale } from '@/i18n/locales'
import { errorKey } from '@/lib/errors'
import type { Escola } from '@/lib/model'
import { Avatar } from '@/ui/Avatar/Avatar'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import {
  type Dashboard,
  dashboardKeys,
  type Drifting,
  fetchDashboard,
  whatsappHref,
} from './dashboardApi'
import { splitPoints } from './dashboardPoints'
import { JuntaHeader } from './JuntaHeader'

/**
 * El tauler.
 *
 * L'ÚNIC DE LA FASE PENSAT PER A PANTALLA GRAN, i l'únic que no es mira des
 * d'una festa. Al mòbil es queda en una columna, com tota la zona junta.
 *
 * UNA SOLA PREGUNTA: qui s'està despenjant i què hi fem. Un número que no
 * canvia cap decisió no hi hauria de ser — per això no hi ha ni un total de
 * socis ni un compte d'activitats fetes. Només la llista de despenjats porta
 * un recordatori, perquè és l'única que demana una acció; la resta són dades
 * i no pretenen concloure res.
 *
 * I EL ZERO TAMBÉ ES DIU. «Ningú despenjat ara mateix. Millor.» és informació;
 * una targeta que desapareix quan tot va bé fa que la junta no sàpiga mai si ho
 * ha mirat o si no hi havia res.
 */

const GUTTER = 'px-[var(--ds-gutter)] lg:px-14'
const CARD = 'border border-surface-5 bg-surface-1 px-10 py-10'
const ACTION = 'mt-6 text-sm font-bold text-brand-label [text-wrap:pretty]'

export function DashboardScreen() {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const periods = usePeriods()
  const [picked, setPicked] = useState<string | null>(null)

  // Els períodes ja porten el curs sencer com a primera fila: afegir-hi un xip
  // propi de «tot el curs» en donava dos que deien el mateix.
  const period = periods.data?.find((p) => p.codi === picked) ?? defaultPeriod(periods.data)
  const bounds: Bounds = periodBounds(period)

  const board = useQuery({
    queryKey: dashboardKeys.board(bounds),
    queryFn: () => fetchDashboard(bounds),
  })

  return (
    <main className="min-h-dvh bg-app pb-14">
      <JuntaHeader viaHistory to="/junta" label={t('junta.back')} className="lg:hidden" />

      <div className={`pt-8 ${GUTTER}`}>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="display text-d-s lg:text-d-md">{t('junta.dashboard.title')}</h1>
            <p className="mt-4 text-md-lo text-fg-muted [text-wrap:pretty]">
              {t('junta.dashboard.lead')}
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            {(periods.data ?? []).map((p) => (
              <Chip
                key={p.codi}
                on={period?.codi === p.codi}
                onClick={() => {
                  setPicked(p.codi)
                }}
              >
                {periodLabel(p, t)}
              </Chip>
            ))}
          </div>
        </div>

        {board.isPending ? (
          <CardsSkeleton />
        ) : board.isError ? (
          <p role="alert" className="py-10 text-md font-bold text-error [text-wrap:pretty]">
            {t(errorKey(board.error))}
          </p>
        ) : (
          <Cards data={board.data} locale={locale} />
        )}
      </div>
    </main>
  )
}

function Cards({
  data,
  locale,
}: {
  readonly data: Dashboard
  readonly locale: ReturnType<typeof toLocale>
}) {
  const { t } = useTranslation()
  const maxAttendance = Math.max(1, ...data.assistencia.map((a) => a.quants))
  const averageLabel = new Intl.NumberFormat(INTL_LOCALE[locale], { maximumFractionDigits: 1 })
  const maxType = Math.max(1, ...data.per_tipus.map((r) => r.mitjana))

  /*
   * D'on surten els punts, i el que no en surt.
   *
   * Des de la migració 80 aquesta llista porta motius que NO sumen: un `avis`
   * que es manté és negatiu, un ajust a mà pot baixar-li a algú, i un avís
   * posat i retirat surt com un zero que existeix. Abans no en portava cap
   * —la funció els filtrava— i el gràfic donava per fet que tot el que hi
   * arribava sumava.
   *
   * ELS QUE NO SUMEN SURTEN DEL GRÀFIC I VAN A UNA LÍNIA DE TEXT A SOTA. La
   * targeta contesta «d'on surten els punts d'aquest curs» d'un cop d'ull, i
   * una sanció no és una font de punts: dibuixar-la al costat del muntatge la
   * posaria a competir amb la resposta. Fora del gràfic es veu que existeix
   * —amb el seu número i el seu signe— sense reclamar l'ull.
   *
   * LES DUES DESCARTADES. Una barra cap a l'altra banda demana un eix al mig,
   * o sigui partir l'amplada en dues meitats i deixar la de «venir» a la
   * meitat del que ocupa avui per fer lloc a una fila que gairebé sempre serà
   * zero; i a sobre el zero no es pot dibuixar. Una secció a part dins la
   * targeta costava un títol, un eyebrow i una segona graella per dir una
   * xifra, i partia en dues una targeta que es llegeix d'una tirada.
   *
   * LA PARTICIÓ I ELS PERCENTATGES VIUEN A `dashboardPoints.ts`, amb la seva
   * prova al costat. Escrits aquí dins no es podien provar sense muntar la
   * pantalla sencera, i les dues coses que hi van fallar —que el signe no
   * decideix què és una font, i que arrodonir cada fila pel seu compte no suma
   * 100— són lògica pura que una prova de quatre línies hauria vist.
   */
  const { sources, notSources } = splitPoints(data.punts_per_motiu)

  return (
    <>
      {/* El número que justifica la fase. Va sol i a dalt de tot. */}
      <section className={`mt-9 ${CARD}`}>
        <div className="flex items-center gap-8">
          <p className="tabular display text-d-lg text-warning">{String(data.despenjats.length)}</p>
          <div className="min-w-0 flex-1">
            <h2 className="display text-d-xs">{t('junta.dashboard.drifting.title')}</h2>
            <p className="mt-[3px] text-sm text-fg-muted [text-wrap:pretty]">
              {t('junta.dashboard.drifting.lead')}
            </p>
          </div>
        </div>

        {data.despenjats.length === 0 ? (
          <p className="mt-8 text-md text-fg-muted [text-wrap:pretty]">
            {t('junta.dashboard.drifting.none')}
          </p>
        ) : (
          <>
            <ul className="mt-8">
              {data.despenjats.map((d) => (
                <Person key={d.id} who={d} locale={locale} />
              ))}
            </ul>
            <p className={ACTION}>{t('junta.dashboard.drifting.action')}</p>
          </>
        )}
      </section>

      <div className="mt-9 grid gap-9 lg:grid-cols-3">
        {/* Assistència: el que es llegeix és la forma de la corba. */}
        <section className={CARD}>
          <h2 className="eyebrow text-fg-muted">{t('junta.dashboard.attendance.title')}</h2>
          {/* `title` nomes parla amb el ratoli: al mobil —on aquest tauler
              tambe es mira— i a un lector de pantalla, les barres eren
              decoracio muda. Una llista amb nom per barra es recorrible. */}
          <p className="tabular mt-3 text-sm font-bold text-fg-secondary [text-wrap:pretty]">
            {t('junta.dashboard.attendance.avg', {
              n: averageLabel.format(average(data.assistencia)),
            })}
          </p>
          {data.assistencia.length === 0 ? null : (
            <>
              {/* Els recomptes van fora de la barra perquè un zero o una
                  barra d'un píxel tenen el mateix dret a una xifra llegible. */}
              <div className="mt-6 overflow-x-auto">
                <ol aria-hidden="true" className="flex gap-3 pb-3">
                  {data.assistencia.map((a) => (
                    <li key={a.id} className="min-w-[48px] flex-1 text-center">
                      <div className="flex h-[106px] flex-col justify-end">
                        <span className="tabular mb-1 text-sm font-bold">{a.quants}</span>
                        <span
                          className="bg-[var(--ds-chart-fill)]"
                          style={{ height: `${String((a.quants / maxAttendance) * 80)}px` }}
                        />
                      </div>
                      <time dateTime={a.starts_at} className="mt-2 block text-xs text-fg-muted">
                        {formatDayMonth(new Date(a.starts_at), locale)}
                      </time>
                    </li>
                  ))}
                </ol>
              </div>
              <details className="mt-3 border-t border-surface-5">
                <summary className="cursor-pointer py-5 text-sm font-bold">
                  {t('junta.dashboard.attendance.detail')}
                </summary>
                <ol>
                  {data.assistencia.map((a) => (
                    <li
                      key={a.id}
                      className="flex items-start justify-between gap-5 border-t border-surface-4 py-4"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold [overflow-wrap:anywhere]">{a.titulo}</p>
                        <time dateTime={a.starts_at} className="text-xs text-fg-muted">
                          {formatDayMonth(new Date(a.starts_at), locale)}
                        </time>
                      </div>
                      <span className="tabular text-sm font-bold">{a.quants}</span>
                    </li>
                  ))}
                </ol>
              </details>
            </>
          )}
        </section>

        {/* Quin tipus funciona. «Sempre plena» hi és perquè sense ella la
            mitjana diu el contrari del que passa: una casa rural de divuit
            places sempre plena no és menys popular que una festa de quaranta. */}
        <section className={CARD}>
          <h2 className="eyebrow text-fg-muted">{t('junta.dashboard.types.title')}</h2>
          <div className="mt-8 grid gap-7">
            {data.per_tipus.map((r) => (
              <div key={r.tipo}>
                <div className="flex justify-between text-md-lo font-bold">
                  <span>{t(`eventType.${r.tipo}`)}</span>
                  <span className="tabular">
                    {t('junta.dashboard.types.avg', { n: averageLabel.format(r.mitjana) })}
                  </span>
                </div>
                <div aria-hidden="true" className="mt-[5px] h-[8px] bg-surface-3">
                  <div
                    className="h-[8px] bg-[var(--ds-chart-fill)]"
                    style={{ width: `${String(Math.round((r.mitjana / maxType) * 100))}%` }}
                  />
                </div>
                {r.sempre_plena ? (
                  <p className="mt-[5px] text-xs text-fg-muted-lo [text-wrap:pretty]">
                    {t('junta.dashboard.types.alwaysFull')}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </section>

        <section className={CARD}>
          <h2 className="eyebrow text-fg-muted">{t('junta.dashboard.schools.title')}</h2>
          <ul className="mt-6">
            {data.escoles.map((s) => (
              <li
                key={s.escola}
                className="flex items-center gap-6 border-b border-surface-4 py-5 last:border-0"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-bold">
                    {t(`escolaShort.${s.escola as Escola}`)}
                  </span>
                  <span
                    className={
                      'mt-[2px] block text-xs ' +
                      (s.actius * 2 < s.socis
                        ? 'text-[var(--ds-warning-deep)]'
                        : 'text-fg-muted-lo')
                    }
                  >
                    {t('junta.dashboard.schools.active', { n: s.actius, total: s.socis })}
                  </span>
                </span>
                <span className="tabular display flex-none text-d-xs">{String(s.punts)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-xs text-fg-muted-lo [text-wrap:pretty]">
            {t('junta.dashboard.schools.note')}
          </p>
        </section>
      </div>

      <div className="mt-9 grid items-start gap-9 lg:grid-cols-[2fr_1fr]">
        <section className={CARD}>
          <h2 className="eyebrow text-fg-muted">{t('junta.dashboard.points.title')}</h2>
          <div className="mt-8 grid gap-6">
            {sources.map((r) => (
              <div key={r.motivo}>
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-6 text-sm font-bold">
                  <span>{t(`motive.${r.motivo}`)}</span>
                  <span className="tabular text-fg-secondary">
                    {r.punts} {t('share.points')} · {r.pct}%
                  </span>
                </div>
                <div aria-hidden="true" className="h-[8px] bg-surface-3">
                  <div
                    className="h-[8px] bg-[var(--ds-chart-fill)]"
                    style={{ width: `${String(r.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {notSources.length === 0 ? null : (
            <div className="mt-9 border-t border-surface-4 pt-7">
              <h3 className="eyebrow-sm text-fg-dim">{t('junta.dashboard.points.notSources')}</h3>
              <ul className="mt-5 grid gap-4">
                {notSources.map((r) => (
                  <li
                    key={r.motivo}
                    className="flex items-baseline justify-between gap-6 text-sm text-fg-secondary"
                  >
                    {/* Quantes vegades, al costat del número. La migració 80 el
                        calcula i el filtra amb cura —un avís retirat són dues
                        files i un sol avís— i fins ara no el mirava ningú. Va
                        aquí i no a les barres perquè aquí és on desfà una
                        lectura ambigua: «avisos −25» pot ser un avís gros o
                        cinc de petits, i la junta que llegeix això vol saber a
                        quantes persones ha d'escriure. */}
                    <span className="[text-wrap:pretty]">
                      {t(`motive.${r.motivo}`)}
                      <span className="text-fg-dim">
                        {' · '}
                        {t('junta.dashboard.points.cases', { count: r.vegades })}
                      </span>
                    </span>
                    <span className="tabular flex-none font-bold">
                      {formatSigned(r.punts, locale)}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-xs text-fg-muted-lo [text-wrap:pretty]">
                {t('junta.dashboard.points.notSourcesNote')}
              </p>
            </div>
          )}
        </section>

        {/* El que el tauler encara no pot dir, escrit a la pantalla i no en un
            comentari: la junta canvia cada any i algú preguntarà. */}
        <section className="border border-surface-5 px-10 py-10">
          <h2 className="eyebrow-sm text-brand-accent">{t('junta.dashboard.limits.title')}</h2>
          <ul className="mt-5 grid gap-4 text-sm text-fg-secondary">
            <li className="[text-wrap:pretty]">— {t('junta.dashboard.limits.years')}</li>
            <li className="[text-wrap:pretty]">— {t('junta.dashboard.limits.write')}</li>
          </ul>
        </section>
      </div>
    </>
  )
}

function Person({
  who,
  locale,
}: {
  readonly who: Drifting
  readonly locale: ReturnType<typeof toLocale>
}) {
  const { t } = useTranslation()
  const href = whatsappHref(who.telefon)

  const schoolYear = [
    who.escola === null ? null : t(`escolaShort.${who.escola as Escola}`),
    who.curs === null ? null : t(`onboarding.year.${String(who.curs)}`),
  ]
    .filter((value) => value !== null)
    .join(' · ')

  return (
    <li className="flex flex-wrap items-start gap-x-7 gap-y-4 border-t border-surface-4 py-6 lg:items-center">
      <div className="flex min-w-0 flex-[1_1_240px] items-start gap-5">
        <Avatar src={null} size={34} />
        <div className="min-w-0">
          <p className="text-base font-bold [overflow-wrap:anywhere]">{who.nom}</p>
          {schoolYear === '' ? null : <p className="mt-1 text-xs text-fg-muted">{schoolYear}</p>}
          <p className="mt-2 text-sm text-fg-secondary [text-wrap:pretty]">
            {t('junta.dashboard.drifting.was', { n: who.hi_va_anar, total: who.comptaven })}
          </p>
          <p className="mt-1 text-sm text-fg-muted [text-wrap:pretty]">
            {who.ultima === null || who.ultima_at === null
              ? t('junta.dashboard.drifting.never')
              : t('junta.dashboard.drifting.last', {
                  event: who.ultima,
                  when: formatDayMonth(new Date(who.ultima_at), locale),
                })}
          </p>
        </div>
      </div>
      {href === null ? (
        <span className="text-sm text-fg-muted-lo lg:flex-none">
          {t('junta.dashboard.drifting.noPhone')}
        </span>
      ) : (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          aria-label={`${t('junta.dashboard.drifting.write')} · ${who.nom}`}
          className="flex min-h-[40px] items-center justify-center border-[1.5px] border-surface-7 px-8 text-sm font-bold text-fg-secondary no-underline lg:flex-none"
        >
          {t('junta.dashboard.drifting.write')}
        </a>
      )}
    </li>
  )
}

function Chip({
  on,
  onClick,
  children,
}: {
  readonly on: boolean
  readonly onClick: () => void
  readonly children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={
        'flex min-h-[40px] items-center rounded-round px-8 text-sm-lo ' +
        (on
          ? 'bg-brand-cta font-bold text-on-brand'
          : 'border border-border-strong font-semibold text-fg-secondary')
      }
    >
      {children}
    </button>
  )
}

/**
 * Com es diu un període.
 *
 * Mateixa cadena de recanvi que el rànquing, i pel mateix motiu: `etiqueta` és
 * opcional —la junta la posa a `/junta/periodes` i sovint no ho fa— i un xip
 * buit és un botó que ningú sap què fa.
 */
function periodLabel(
  period: { readonly codi: string; readonly etiqueta: string | null },
  t: ReturnType<typeof useTranslation>['t'],
): string {
  return t(`ranking.period.${period.codi}`, { defaultValue: period.etiqueta ?? period.codi })
}

function average(points: readonly { readonly quants: number }[]): number {
  if (points.length === 0) return 0
  return Math.round(points.reduce((n, p) => n + p.quants, 0) / points.length)
}

/**
 * El tauler no és una llista: és una targeta ampla i després dues graelles.
 *
 * Per això la silueta no repeteix una fila. Repetir-ne una hauria promès una
 * llista i hauria hagut de desfer-la sencera en arribar les dades.
 */
function CardsSkeleton() {
  return (
    <Skeleton>
      <div className={`mt-9 ${CARD}`}>
        <div className="flex items-center gap-8">
          <SkeletonBar w="w-[62px]" h="h-[44px]" className="flex-none" />
          <div className="min-w-0 flex-1">
            <SkeletonBar w="w-[55%]" h="h-[18px]" />
            <SkeletonBar w="w-[80%]" h="h-[12px]" className="mt-[3px]" />
          </div>
        </div>
      </div>

      <div className="mt-9 grid gap-9 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className={CARD}>
            <SkeletonBar w="w-[45%]" h="h-[10px]" />
            <SkeletonBar w="w-full" h="h-[120px]" className="mt-8" />
          </div>
        ))}
      </div>

      <div className="mt-9 grid items-start gap-9 lg:grid-cols-[2fr_1fr]">
        <div className={CARD}>
          <SkeletonBar w="w-[38%]" h="h-[10px]" />
          <div className="mt-8 grid gap-6">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="grid gap-3">
                <div className="flex justify-between gap-6">
                  <SkeletonBar w="w-[30%]" h="h-[12px]" />
                  <SkeletonBar w="w-[22%]" h="h-[12px]" />
                </div>
                <SkeletonBar w="w-full" h="h-[8px]" />
              </div>
            ))}
          </div>
        </div>
        <div className="border border-surface-5 px-10 py-10">
          <SkeletonBar w="w-[52%]" h="h-[10px]" />
          <div className="mt-5 grid gap-4">
            {[0, 1, 2].map((i) => (
              <SkeletonBar key={i} w="w-full" h="h-[12px]" />
            ))}
          </div>
        </div>
      </div>
    </Skeleton>
  )
}
