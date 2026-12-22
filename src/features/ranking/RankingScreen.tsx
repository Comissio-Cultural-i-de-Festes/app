import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { MemberLink } from '@/features/member/MemberLink'
import { PendingNote } from '@/features/session/PendingNote'
import { useAccess } from '@/features/session/useMyProfile'
import { useUserId } from '@/features/session/useUserId'
import { ShareCard } from '@/features/share/ShareCard'
import { formatOrdinal } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { type Card, loadCardImage } from '@/lib/cards'
import type { Escola } from '@/lib/model'
import { Avatar } from '@/ui/Avatar/Avatar'
import { Button } from '@/ui/Button/Button'
import { Nota } from '@/ui/Nota/Nota'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import type { Period, RankingRow } from './api'
import { Barres } from './Barres'
import { defaultPeriod, useBoard, usePeriods } from './useRanking'

/**
 * The leaderboard.
 *
 * La posició del soci és una referència de lectura. Les files tenen el
 * mateix pes i l'ordre continua venint del servidor, també quan hi ha empats.
 */

const GUTTER = 'px-[var(--ds-gutter)]'
const LIST_LIMIT = 100

export function RankingScreen() {
  const { t, i18n } = useTranslation()

  // Queda fila a la dreta?
  const chips = useRef<HTMLDivElement>(null)
  const [moreChips, setMoreChips] = useState(false)
  const measureChips = useCallback(() => {
    const el = chips.current
    if (el === null) return
    setMoreChips(el.scrollWidth - el.scrollLeft - el.clientWidth > 4)
  }, [])
  const locale = toLocale(i18n.resolvedLanguage)
  const userId = useUserId()

  // El rànquing surt de funcions que només responen a qui ja és actiu: a un
  // pendent li arriben buides, i «ningú no ha fet punts» seria fals. En lloc
  // d'això, la línia que diu quan s'obre.
  const { closed } = useAccess()

  const periods = usePeriods()

  useEffect(() => {
    measureChips()
    window.addEventListener('resize', measureChips)
    return () => {
      window.removeEventListener('resize', measureChips)
    }
  }, [measureChips, periods.data])
  const [chosen, setChosen] = useState<string | null>(null)
  const fallback = defaultPeriod(periods.data)
  const period = periods.data?.find((p) => p.codi === chosen) ?? fallback

  const board = useBoard(period)
  const me = board.rows.find((r) => r.user_id === userId) ?? null
  // Si el tall cau en un empat, les files amb la mateixa posició han de
  // continuar juntes encara que el resultat ocupi més de cent files.
  const lastPosition = board.rows[LIST_LIMIT - 1]?.posicio
  const listed =
    lastPosition === undefined
      ? board.rows
      : board.rows.filter((row) => row.posicio <= lastPosition)
  // ELS TRES PRIMERS I EL TEU TRAM, i la llista sencera a un toc. Obrir-la per dalt
  // i haver de baixar vint files per trobar-se és com es fa que algú no hi torni.
  // Amb la gent que tens a dues places a cada banda, el que es veu és amb qui vas.
  const [all, setAll] = useState(false)
  const indexOf = (row: RankingRow | undefined) => (row === undefined ? -1 : listed.indexOf(row))
  const at = me === null ? -1 : listed.indexOf(me)
  const near = listed.filter((_, i) => i < 3 || (at >= 0 && Math.abs(i - at) <= 2))
  const shown = all || listed.length - near.length < 3 ? listed : near
  const weeklyOf = (escola: Escola): string | null => {
    const week = board.weekly.get(escola) ?? 0
    return week > 0 ? t('ranking.thisWeek', { count: week }) : null
  }
  // Només es mostra quan de debò has pujat. Una targeta que diu «+0 posicions»
  // no és una cosa que ningú posi en una història.
  const climb = me === null ? 0 : (board.deltas.get(me.user_id) ?? 0)
  const mySchool =
    me?.escola == null ? null : (board.schools.find((s) => s.escola === me.escola) ?? null)

  return (
    <main className="with-tabbar min-h-dvh bg-app">
      <div className="sticky top-[var(--ds-sticky-top)] z-20 border-b-[3px] border-fg bg-app pt-[var(--ds-safe-top-min)]">
        <div className={`flex flex-col gap-4 pt-4 ${GUTTER}`}>
          <h1 className="display text-d-md">{t('nav.ranking')}</h1>
          {periods.data === undefined ? (
            <div className="min-h-[44px]" />
          ) : periods.data.length > 1 ? (
            // La fila fa scroll amb la barra amagada: en un mòbil estret el
            // darrer trimestre queda tallat fora i res no deia que s'hi
            // pogués arribar. El degradat només hi és mentre queda fila per
            // veure, així que no menteix quan ja s'ha arribat al final.
            <div className="relative min-w-0">
              <div
                ref={chips}
                onScroll={measureChips}
                className="flex min-w-0 gap-8 overflow-x-auto [scrollbar-width:none]"
                role="group"
                aria-label={t('ranking.periodLabel')}
              >
                {periods.data.map((p) => (
                  <PeriodChip
                    key={p.codi}
                    period={p}
                    active={p.codi === period?.codi}
                    onSelect={() => {
                      setChosen(p.codi)
                    }}
                  />
                ))}
              </div>
              {moreChips ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-0 w-9 bg-[linear-gradient(to_right,transparent,var(--ds-bg-app))]"
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {board.isError ? (
        <div className="px-[var(--ds-gutter)] pt-10">
          <Nota
            alerta
            titol={t(board.messageKey)}
            accio={
              <Button variant="secondary" onClick={board.refetch}>
                {t('actions.retry')}
              </Button>
            }
          />
        </div>
      ) : closed ? (
        // Una baixa no té res a bescanviar i no se li diu res: la nota només es
        // pinta per a un pendent, i el contenidor, tampoc.
        <PendingNote className={`${GUTTER} py-16 text-center`} />
      ) : board.isPending ? (
        <BoardSkeleton />
      ) : board.rows.length === 0 && board.schools.length === 0 ? (
        <div className="px-[var(--ds-gutter)] pt-10">
          <Nota
            titol={t('ranking.nothingYet')}
            accio={
              <Link
                to="/"
                className="inline-flex min-h-[44px] items-center text-lg font-bold text-fg underline decoration-2 underline-offset-4"
              >
                {t('nav.home')}
              </Link>
            }
          />
        </div>
      ) : (
        <>
          {board.schools.length === 0 ? null : (
            <section className={`pt-10 ${GUTTER}`}>
              <h2 className="display text-d-s">{t('ranking.schools')}</h2>
              <p className="mt-2 mb-7 text-md text-fg-muted">{t('ranking.schoolsPerCap')}</p>
              <Barres
                schools={board.schools}
                mine={me?.escola ?? null}
                foot={(school) =>
                  [
                    t('ranking.schoolFoot', {
                      members: school.membres,
                      count: school.esdeveniments,
                    }),
                    weeklyOf(school.escola),
                  ]
                    .filter((part): part is string => part !== null)
                    .join(' · ')
                }
              />
            </section>
          )}

          {board.rows.length === 0 ? null : (
            <section className="pt-12 pb-8">
              <div className={GUTTER}>
                <h2 className="display text-d-s">{t('ranking.individual')}</h2>
                {me === null ? null : (
                  <p className="mt-2 text-lg font-semibold">
                    {t('ranking.you', {
                      position: formatOrdinal(me.posicio, locale),
                      total: board.rows.length,
                    })}
                    {' · '}
                    <span className="tabular">{t('units.points', { count: me.punts })}</span>
                  </p>
                )}
                {me !== null && climb > 0 ? (
                  <ShareCard
                    variant="quiet"
                    card={async (): Promise<Card> => ({
                      kind: 'ranking',
                      photo: await loadCardImage(me.avatar_url),
                      // La mateixa etiqueta que mostren els xips de període, perquè la targeta i la
                      // pantalla no puguin discrepar sobre quines setmanes són.
                      eyebrow:
                        period == null
                          ? t('share.ranking')
                          : `${t('share.ranking')} · ${t(`ranking.period.${period.codi}`, {
                              defaultValue: period.etiqueta ?? period.codi,
                            })}`,
                      delta: `+${String(climb)}`,
                      deltaLabel: t('share.positions'),
                      deltaSub: t('share.inAWeek'),
                      from: formatOrdinal(me.posicio + climb, locale),
                      to: formatOrdinal(me.posicio, locale),
                      outOf: t('share.outOf', { count: board.rows.length }),
                      points: String(me.punts),
                      pointsLabel: t('share.points'),
                      extra:
                        mySchool === null ? null : formatOrdinal(mySchool.posicio, locale, 'f'),
                      extraLabel:
                        mySchool === null
                          ? null
                          : t('share.schoolGoes', {
                              escola: t(`escola.${mySchool.escola satisfies Escola}`),
                            }),
                    })}
                    name={['ranquing', String(me.posicio)]}
                  />
                ) : null}
              </div>
              <ol className="mt-6 border-t border-surface-7">
                {shown.map((row, i) => (
                  <MemberLine
                    key={row.user_id}
                    row={row}
                    mine={row.user_id === userId}
                    // El salt entre els tres primers i el teu tram, dit amb un
                    // forat: les files del mig hi són, al botó de sota.
                    gap={i > 0 && !all && indexOf(row) - indexOf(shown[i - 1]) > 1}
                  />
                ))}
              </ol>
              {shown.length < listed.length ? (
                <div className={`pt-7 ${GUTTER}`}>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setAll(true)
                    }}
                  >
                    {t('ranking.all', { count: board.rows.length })}
                  </Button>
                </div>
              ) : board.rows.length > listed.length ? (
                <p className={`pt-7 text-md text-fg-muted [text-wrap:pretty] ${GUTTER}`}>
                  {t('ranking.cutOff')}
                </p>
              ) : null}
            </section>
          )}
        </>
      )}
    </main>
  )
}

// ── els xips de període ───────────────────────────────────────────────────────

function PeriodChip({
  period,
  active,
  onSelect,
}: {
  readonly period: Period
  readonly active: boolean
  readonly onSelect: () => void
}) {
  const { t } = useTranslation()

  // Els períodes que inventa la junta no tenen traducció, així que porten la seva
  // pròpia etiqueta. Millor que mostrar a algú la cadena «t4».
  const label = t(`ranking.period.${period.codi}`, { defaultValue: period.etiqueta ?? period.codi })

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={
        'display flex min-h-[44px] items-center border-0 border-b-[6px] bg-transparent px-0 pt-3 text-d-xs whitespace-nowrap ' +
        (active ? 'border-brand-cta text-brand-icon' : 'border-transparent text-fg-muted')
      }
    >
      {label}
    </button>
  )
}

function BoardSkeleton() {
  return (
    <Skeleton className={`pt-10 ${GUTTER}`}>
      <SkeletonBar w="w-[42%]" h="h-[30px]" />
      <div className="mt-9 flex flex-col gap-6">
        {['w-full', 'w-[66%]', 'w-[48%]'].map((w) => (
          <div key={w}>
            <SkeletonBar w="w-[46%]" h="h-[27px]" />
            <SkeletonBar w={w} h="h-[14px]" className="mt-2" />
          </div>
        ))}
      </div>
      <SkeletonBar w="w-[52%]" h="h-[30px]" className="mt-14" />
      <div className="mt-8 flex flex-col gap-7">
        {[0, 1, 2, 3, 4].map((i) => (
          <SkeletonBar key={i} w="w-full" h="h-[38px]" />
        ))}
      </div>
    </Skeleton>
  )
}

// ── a member ────────────────────────────────────────────────────────────────

function MemberLine({
  row,
  mine,
  gap,
}: {
  readonly row: RankingRow
  readonly mine: boolean
  /** Abans d'aquesta en falten: s'hi deixa aire i una ratlla de punts. */
  readonly gap: boolean
}) {
  const { t } = useTranslation()

  return (
    <li
      value={row.posicio}
      className={
        'border-b border-surface-5 ' +
        (gap ? 'mt-7 border-t-2 border-t-surface-8 [border-top-style:dotted] ' : '') +
        (mine ? 'bg-brand-cta text-on-brand' : '')
      }
    >
      {/* Tota la fila és la porta al perfil d'aquesta persona, i no un botó
          afegit al final: la cara i el nom ja són el que la gent prem, i un
          objectiu de 44 px d'alçada que ocupa l'amplada sencera és el que fa que
          no calgui apuntar. `text-fg` perquè `a` porta el color d'enllaç i
          aquesta llista no n'és una. */}
      <MemberLink
        userId={row.user_id}
        label={t('nav.ranking')}
        className="flex min-h-[60px] items-center gap-6 px-[var(--ds-gutter)] py-4 text-inherit no-underline"
      >
        <p
          className={
            'display tabular w-[34px] flex-none text-d-sm ' + (mine ? '' : 'text-fg-muted')
          }
        >
          {row.posicio}
        </p>

        <Avatar src={row.avatar_url} size={36} />

        <div className="min-w-0 flex-1">
          <p
            className={'text-lg [overflow-wrap:anywhere] ' + (mine ? 'font-bold' : 'font-semibold')}
          >
            {mine ? t('ranking.mine', { name: row.nombre }) : row.nombre}
          </p>
          {row.escola === null ? null : (
            <p className={'text-sm ' + (mine ? '' : 'text-fg-muted')}>
              {t(`escolaShort.${row.escola satisfies Escola}`)}
            </p>
          )}
        </div>

        <p className="display tabular flex-none text-right text-d-sm">{row.punts}</p>
      </MemberLink>
    </li>
  )
}
