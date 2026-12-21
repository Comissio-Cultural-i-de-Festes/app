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

import type { Period, RankingRow, SchoolRow } from './api'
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
  // Only offered when you actually went up. A card that says "+0 posicions"
  // is not a thing anybody puts on a story.
  const climb = me === null ? 0 : (board.deltas.get(me.user_id) ?? 0)
  const mySchool =
    me?.escola == null ? null : (board.schools.find((s) => s.escola === me.escola) ?? null)

  return (
    <main className="with-tabbar min-h-dvh bg-app">
      <div className="sticky top-[var(--ds-sticky-top)] z-20 border-b border-surface-5 bg-app pt-[var(--ds-safe-top-min)]">
        <div className={`flex flex-col gap-6 pt-4 pb-6 ${GUTTER}`}>
          <h1 className="display text-d-s">{t('nav.ranking')}</h1>
          {periods.data && periods.data.length > 1 ? (
            // La fila fa scroll amb la barra amagada: en un mòbil estret el
            // darrer trimestre queda tallat fora i res no deia que s'hi
            // pogués arribar. El degradat només hi és mentre queda fila per
            // veure, així que no menteix quan ja s'ha arribat al final.
            <div className="relative min-w-0">
              <div
                ref={chips}
                onScroll={measureChips}
                className="flex min-w-0 gap-[6px] overflow-x-auto pb-2 [scrollbar-width:none]"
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
                  className="pointer-events-none absolute top-0 right-0 bottom-2 w-9 bg-[linear-gradient(to_right,transparent,var(--ds-bg-app))]"
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {!closed && me !== null ? (
        <section className={`border-b border-surface-5 py-5 ${GUTTER}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-4 text-sm font-bold">
            <p>
              {t('ranking.you', {
                position: formatOrdinal(me.posicio, locale),
                total: board.rows.length,
              })}
            </p>
            <p>
              <span className="tabular">{me.punts}</span> {t('share.points')}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-6 text-sm">
            <Link to="/perfil" className="flex min-h-[44px] items-center font-semibold">
              {t('nav.profile')}
            </Link>
            {climb > 0 ? (
              <ShareCard
                variant="quiet"
                card={async (): Promise<Card> => ({
                  kind: 'ranking',
                  photo: await loadCardImage(me.avatar_url),
                  // The same label the period chips show, so the card and the
                  // screen cannot disagree about which weeks it is about.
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
                  extra: mySchool === null ? null : formatOrdinal(mySchool.posicio, locale, 'f'),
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
        </section>
      ) : null}

      {board.isError ? (
        <div role="alert" className={`flex items-center justify-between gap-3 py-4 ${GUTTER}`}>
          <p className="text-sm text-error [text-wrap:pretty]">{t(board.messageKey)}</p>
          <button
            type="button"
            onClick={board.refetch}
            className="-mr-3 min-h-[44px] flex-none px-3 text-sm font-bold text-brand-label"
          >
            {t('actions.retry')}
          </button>
        </div>
      ) : closed ? (
        // Una baixa no té res a bescanviar i no se li diu res: la nota només es
        // pinta per a un pendent, i el contenidor, tampoc.
        <PendingNote className={`${GUTTER} py-16 text-center`} />
      ) : board.isPending ? (
        <p className={`${GUTTER} py-16 text-center text-fg-muted`}>{t('state.loading')}</p>
      ) : board.rows.length === 0 && board.schools.length === 0 ? (
        <div className={`${GUTTER} py-16 text-center`}>
          <p className="text-md text-fg-muted [text-wrap:pretty]">{t('ranking.nothingYet')}</p>
          <Link to="/idees" className="inline-flex min-h-[44px] items-center font-bold">
            {t('nav.proposals')}
          </Link>
        </div>
      ) : (
        <>
          {board.schools.length === 0 ? null : (
            <section>
              <div className={`pt-[18px] pb-[6px] ${GUTTER}`}>
                <h2 className="display text-d-xs">{t('ranking.schools')}</h2>
              </div>
              <ul>
                {board.schools.map((school) => (
                  <SchoolLine
                    key={school.escola}
                    school={school}
                    mine={school.escola === me?.escola}
                    weekly={board.weekly.get(school.escola) ?? null}
                  />
                ))}
              </ul>
            </section>
          )}

          {listed.length === 0 ? null : (
            <section>
              <div
                className={`mt-[22px] flex flex-wrap items-baseline justify-between gap-4 border-b border-surface-5 pb-4 ${GUTTER}`}
              >
                <h2 className="display text-d-xs">{t('ranking.individual')}</h2>
                <p className="text-xs font-semibold text-fg-dim">
                  {t('ranking.listed', { count: board.rows.length })}
                </p>
              </div>
              <ul>
                {listed.map((row) => (
                  <MemberLine key={row.user_id} row={row} mine={row.user_id === userId} />
                ))}
              </ul>
              {board.rows.length > listed.length ? (
                <p
                  className={`pt-[18px] pb-6 text-sm text-[var(--ds-text-muted-lo)] [text-wrap:pretty] ${GUTTER}`}
                >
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

// ── the period chips ────────────────────────────────────────────────────────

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

  // Periods the junta invents have no translation, so they carry their own
  // label. Better than showing somebody the string "t4".
  const label = t(`ranking.period.${period.codi}`, { defaultValue: period.etiqueta ?? period.codi })

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={
        'flex min-h-[44px] items-center rounded-[22px] px-6 text-sm-lo whitespace-nowrap ' +
        (active
          ? 'bg-brand-cta font-bold text-on-brand'
          : 'border border-border-strong font-semibold text-fg-secondary')
      }
    >
      {label}
    </button>
  )
}

// ── a school ────────────────────────────────────────────────────────────────

function SchoolLine({
  school,
  mine,
  weekly,
}: {
  readonly school: SchoolRow
  readonly mine: boolean
  readonly weekly: number | null
}) {
  const { t } = useTranslation()

  return (
    <li
      className={
        'flex items-center gap-[13px] border-b border-surface-4 px-[var(--ds-gutter)] py-[14px] ' +
        (mine ? 'selected--soft' : '')
      }
    >
      <p className="tabular display w-[26px] flex-none text-d-xs text-fg-muted">{school.posicio}</p>

      {/* `min-w-0`, com totes les altres llistes de l'app. Sense ell la columna
          del mig no baixa del seu contingut mínim, i la fila sencera se'n va
          20 px més enllà del gutter: la pàgina agafa scroll horitzontal d'un
          píxel i el total queda enganxat a la vora. Es veu en català i no en
          castellà —«aquesta setmana» és quatre caràcters més llarg que «esta
          semana»— que és la manera més cara de trobar-ho. */}
      <div className="min-w-0 flex-1">
        {/* `flex-wrap`: el xip és una etiqueta, no part del nom. Quan no hi cap
            al costat baixa a la línia de sota en lloc de tapar-lo —que és el
            que feia quan el nom podia encongir per sota del seu contingut. */}
        <div className="flex flex-wrap items-center gap-[7px]">
          <span className="text-lg font-bold [text-wrap:pretty] tracking-[-0.01em]">
            {t(`escola.${school.escola satisfies Escola}`)}
          </span>
          {mine ? (
            <span className="rounded-xs bg-brand-cta px-[7px] py-[3px] text-[10.5px] font-extrabold tracking-[0.1em] whitespace-nowrap text-on-brand uppercase">
              {t('ranking.yours')}
            </span>
          ) : null}
        </div>
        <p className="mt-[3px] text-sm-lo text-[var(--ds-text-muted-lo)]">
          {t('ranking.schoolFoot', {
            members: school.membres,
            count: school.esdeveniments,
          })}
        </p>
      </div>

      <div className="flex-none text-right">
        <p className="tabular display text-d-xs">{school.punts_totals}</p>
        {weekly !== null && weekly > 0 ? (
          <p className="mt-[2px] text-xs-lo font-bold text-success">
            {t('ranking.thisWeek', { count: weekly })}
          </p>
        ) : null}
      </div>
    </li>
  )
}

// ── a member ────────────────────────────────────────────────────────────────

function MemberLine({ row, mine }: { readonly row: RankingRow; readonly mine: boolean }) {
  const { t } = useTranslation()

  return (
    <li className={'border-b border-surface-3 ' + (mine ? 'selected' : '')}>
      {/* Tota la fila és la porta al perfil d'aquesta persona, i no un botó
          afegit al final: la cara i el nom ja són el que la gent prem, i un
          objectiu de 44 px d'alçada que ocupa l'amplada sencera és el que fa que
          no calgui apuntar. `text-fg` perquè `a` porta el color d'enllaç i
          aquesta llista no n'és una. */}
      <MemberLink
        userId={row.user_id}
        label={t('nav.ranking')}
        className="flex items-center gap-[11px] px-[var(--ds-gutter)] py-5 text-fg no-underline"
      >
        <p
          className={
            'display tabular w-[30px] flex-none text-right text-d-xs ' +
            (mine ? 'text-fg-selected' : 'text-fg-muted')
          }
        >
          {row.posicio}
        </p>

        <Avatar src={row.avatar_url} size={32} ring={mine} />

        <div className="min-w-0 flex-1">
          <p
            className={'text-base [overflow-wrap:anywhere] ' + (mine ? 'font-bold' : 'font-medium')}
          >
            {mine ? t('ranking.mine', { name: row.nombre }) : row.nombre}
          </p>
          {row.escola === null ? null : (
            <p className="mt-[2px] text-xs-lo font-semibold tracking-[0.05em] text-fg-dim uppercase">
              {t(`escolaShort.${row.escola satisfies Escola}`)}
            </p>
          )}
        </div>

        <p className="tabular flex-none text-right text-base font-bold text-fg-secondary">
          {row.punts}
        </p>
      </MemberLink>
    </li>
  )
}
