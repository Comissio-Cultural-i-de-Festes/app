import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useCallback, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { PRIVACY_PATH, TERMS_PATH } from '@/App'
import { AdhesiuNou } from '@/features/badges/AdhesiuNou'
import { type BadgeRow, badgeKeys, fetchMyBadges, markBadgesSeen } from '@/features/badges/api'
import { BadgeSheet } from '@/features/badges/BadgeSheet'
import { Falten, Plafo } from '@/features/badges/Plafo'
import { type BadgeCard, cardOf, CATALOGUE, hintOf, isEarned } from '@/features/badges/catalogue'
import { escolaLabel } from '@/features/member/escolaLabel'
import { memberSubtitle } from '@/features/member/subtitle'
import { periodBounds, rankingKeys } from '@/features/ranking/api'
import { fetchRanking } from '@/features/ranking/api'
import { defaultPeriod, usePeriods } from '@/features/ranking/useRanking'
import { signOutHere } from '@/features/session/signOut'
import { isJunta, useAccess, useMyProfile } from '@/features/session/useMyProfile'
import { useUserId } from '@/features/session/useUserId'
import { formatOrdinal } from '@/i18n/format'
import { SUPPORTED_LOCALES, toLocale } from '@/i18n/locales'
import { errorKey } from '@/lib/errors'
import { HERE, IDEAS, PROVES, SCANS, count } from '@/lib/queue'
import { invalidateData } from '@/lib/signedQuery'
import { useAvailability } from '@/lib/useAvailability'
import type { EventType } from '@/lib/model'
import { Button, ButtonLink } from '@/ui/Button/Button'
import { Confirm } from '@/ui/Confirm/Confirm'
import { Wordmark } from '@/ui/Logo/Logo'
import { move } from '@/ui/motion'
import { Nota } from '@/ui/Nota/Nota'
import { TEMES, temaTriat, triaTema } from '@/ui/nit'
import { PersonHead, PersonHeadSkeleton } from '@/ui/PersonHead/PersonHead'
import { NavRow, ROW } from '@/ui/Row/Row'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { AvisosCard } from './AvisosCard'
import { AvisosMobilRow } from './AvisosMobilRow'
import { puntsColor } from './ledger'
import { LedgerRow } from './LedgerRow'
import { MyCalendarRow } from './MyCalendarRow'
import { HoresCard } from './HoresCard'
import { Penja } from './Penja'
import { StreakCard } from './StreakCard'
import { useMyEvents } from './useMyEvents'
import {
  byMotive,
  fetchAttendedCount,
  fetchPointsOf,
  profileScreenKeys,
  setHideFromRanking,
} from './api'

/** Primer les nits i els adhesius; punts i hores, plegats. */

const GUTTER = 'px-[var(--ds-gutter)]'

export function ProfileScreen() {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const userId = useUserId()
  const client = useQueryClient()
  const { data: profile, isPending: profilePending } = useMyProfile()
  const { closed, pending: waiting } = useAccess()
  const mine = useMyEvents()
  const settings = useRef<HTMLHeadingElement>(null)

  const periods = usePeriods()
  const bounds = periodBounds(defaultPeriod(periods.data))
  const ranking = useQuery({
    queryKey: rankingKeys.individual(bounds),
    queryFn: () => fetchRanking(bounds),
    enabled: periods.isSuccess,
  })
  const points = useQuery({
    queryKey: profileScreenKeys.points(userId),
    queryFn: () => fetchPointsOf(userId),
  })
  const attended = useQuery({
    queryKey: profileScreenKeys.attended(userId),
    queryFn: () => fetchAttendedCount(userId),
  })

  // Si les lectures teves no arriben, les altres tampoc: un sol avís i no caixes buides.
  const view = useAvailability([points, attended])

  const hide = useMutation({
    mutationFn: (hidden: boolean) => setHideFromRanking(userId, hidden),
    onSuccess: async () => {
      await invalidateData(client)
    },
  })

  const me = ranking.data?.find((r) => r.user_id === userId) ?? null
  const totals = byMotive(points.data ?? [])
  // El que has fet, independentment que surtis al rànquing o no.
  const myPoints = totals.reduce((sum, row) => sum + row.punts, 0)
  const hidden = profile?.hide_from_ranking === true

  // Sense grau: el teu perfil ja té «La teva foto i el teu nom» a sota, i qui
  // vulgui veure com el veuen els altres hi té el seu propi full a `/soci/:id`,
  // que sí que el porta.
  const subtitle = memberSubtitle({
    escola: profile == null ? null : escolaLabel(profile, t),
    curs: profile?.curs == null ? null : t(`onboarding.year.${String(profile.curs)}`),
    grau: null,
    // Un pendent encara no és soci ni surt enlloc.
    cua:
      waiting || profile?.created_at == null
        ? null
        : t('profile.memberSince', { year: new Date(profile.created_at).getFullYear() }),
  })

  // Quantes coses esperen xarxa, o `null` mentre no s'ha preguntat.
  const [pending, setPending] = useState<number | null>(null)
  const [closing, setClosing] = useState(false)
  const [tema, setTema] = useState(temaTriat)

  // `signOut()` buida les cues: si n'hi ha, abans es demana confirmació.
  async function askSignOut(): Promise<void> {
    const counts = await Promise.all([SCANS, IDEAS, HERE, PROVES].map((store) => count(store)))
    const total = counts.reduce((sum, n) => sum + n, 0)
    if (total === 0) {
      await signOut()
      return
    }
    setPending(total)
  }

  async function signOut(): Promise<void> {
    setClosing(true)
    if (!(await signOutHere(userId))) setClosing(false)
  }

  // Què diu la fila d'Ajustos, que és tres coses diferents: la de Google, una
  // que ha pujat ella, o les ratlles. Dir «la del Google» a qui s'acaba de
  // penjar una foto seva seria mentida, i és l'únic lloc de la pantalla on es
  // pot saber.
  const photoSub =
    profile?.avatar_url == null
      ? t('profile.settings.photoSubNone')
      : profile.avatar_url.startsWith('http')
        ? t('profile.settings.photoSubGoogle')
        : t('profile.settings.photoSubOwn')

  return (
    <main className="with-tabbar min-h-dvh bg-app">
      <header
        className={`sticky top-[var(--ds-sticky-top)] z-20 flex min-h-[calc(var(--ds-safe-top-min)+58px)] items-center justify-between gap-6 bg-app pt-[var(--ds-safe-top-min)] pb-5 ${GUTTER}`}
      >
        <Wordmark size={54} className="shrink-0" />
        {/* Els ajustos són a baix de tot perquè s'hi va dos cops l'any, i des d'aquí
            perquè aquells dos cops no s'hagi de travessar tota la pantalla. */}
        <button
          type="button"
          onClick={() => {
            settings.current?.scrollIntoView({ block: 'start' })
            settings.current?.focus({ preventScroll: true })
          }}
          className="min-h-[44px] border-0 bg-transparent px-0 text-lg font-bold underline decoration-2 underline-offset-4"
        >
          {t('profile.settings.title')}
        </button>
      </header>

      {profilePending ? (
        <PersonHeadSkeleton className={GUTTER} />
      ) : (
        <PersonHead
          src={profile?.avatar_url ?? null}
          nombre={profile?.nombre ?? ''}
          subtitle={subtitle}
          note={isJunta(profile) ? t('profile.youAreJunta') : undefined}
          edit={{ to: '/perfil/editar', label: t('profile.photo.badge') }}
          className={GUTTER}
        />
      )}

      {/* A dalt perquè la junta hi entra sovint. */}
      {isJunta(profile) ? (
        <div className={`pt-7 ${GUTTER}`}>
          <ButtonLink to="/junta" variant="secondary">
            {t('profile.settings.junta')}
          </ButtonLink>
        </div>
      ) : null}

      {view.unavailable ? (
        <div className={`pt-10 ${GUTTER}`}>
          <Nota
            alerta
            titol={t(view.messageKey)}
            accio={
              <Button variant="secondary" onClick={view.retry}>
                {t('actions.retry')}
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <Penja
            userId={userId}
            title={t('profile.penja.penja')}
            coming={mine.events
              .filter((e) => e.tipo !== 'reunio')
              .map((e) => ({
                event_id: e.id,
                starts_at: e.starts_at,
                tipo: e.tipo as EventType,
                titol: e.titulo,
              }))}
            empty={t('profile.penja.none')}
            next={t('profile.penja.next')}
          />

          {closed ? null : <Adhesius attended={attended.data} />}

          <section className={`pt-12 ${GUTTER}`}>
            <h2 className="sr-only">{t('nav.ranking')}</h2>
            <p className="text-lg [text-wrap:pretty]">
              <span className="display tabular text-d-md">
                {me?.punts ?? (points.data ? myPoints : '—')}
              </span>{' '}
              <span className="font-semibold">
                {t('profile.stats.points')}
                {me === null
                  ? null
                  : ` · ${t('home.rank.you', {
                      position: formatOrdinal(me.posicio, locale),
                      total: ranking.data?.length ?? 0,
                    })}`}
              </span>
            </p>
            <div className="mt-4 border-t border-surface-7">
              <NavRow to="/ranquing" title={t('home.rank.link')} />
              <NavRow
                to="/perfil/nits"
                title={t('profile.settings.nights')}
                sub={t('profile.settings.nightsSub')}
              />
            </div>
          </section>

          <StreakCard />
          {waiting ? null : <HoresCard />}

          <Plegat title={t('profile.breakdown.title')} className={`pt-9 ${GUTTER}`}>
            {points.isPending ? (
              // La forma real: tres motius amb la seva xifra a la dreta.
              <Skeleton className="mt-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className={ROW}>
                    <div className="min-w-0 flex-1">
                      <SkeletonBar w="w-[55%]" h="h-[14px]" />
                      <SkeletonBar w="w-[30%]" h="h-[11px]" className="mt-[5px]" />
                    </div>
                    <SkeletonBar w="w-[34px]" h="h-[17px]" className="flex-none" />
                  </div>
                ))}
              </Skeleton>
            ) : totals.length === 0 ? (
              <p className="py-8 text-md text-fg-muted [text-wrap:pretty]">
                {t('profile.breakdown.empty')}
              </p>
            ) : (
              <ul className="mt-2">
                {totals.map((row) => (
                  <li key={row.motivo} className={ROW}>
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-semibold">{t(`motive.${row.motivo}`)}</p>
                      <p className="mt-[3px] text-sm-lo text-[var(--ds-text-muted-lo)]">
                        {t('profile.breakdown.times', { count: row.vegades })}
                      </p>
                    </div>
                    {/* El color segueix el signe: un motiu pot sumar en negatiu. */}
                    <p
                      className={`tabular flex-none text-xl font-extrabold ${puntsColor(row.punts)}`}
                    >
                      {row.punts > 0 ? '+' : ''}
                      {row.punts}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            {points.data && points.data.length > 0 ? (
              <>
                <h3 className="eyebrow-sm pt-8">{t('profile.history.title')}</h3>
                <ul className="mt-2">
                  {points.data.slice(0, 6).map((row) => (
                    <LedgerRow key={row.id} row={row} />
                  ))}
                </ul>
              </>
            ) : null}
          </Plegat>

          <AvisosCard userId={userId} />
        </>
      )}

      <section className={`pt-12 pb-8 ${GUTTER}`}>
        <h2 ref={settings} tabIndex={-1} className="eyebrow outline-none">
          {t('profile.settings.title')}
        </h2>

        {waiting ? null : (
          <>
            <button
              type="button"
              role="switch"
              aria-checked={!hidden}
              disabled={hide.isPending}
              onClick={() => {
                hide.mutate(!hidden)
              }}
              className={`${ROW} w-full text-left`}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold">
                  {t('profile.settings.public')}
                </span>
                <span className="mt-[3px] block text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
                  {hidden ? t('profile.settings.publicOff') : t('profile.settings.publicOn')}
                </span>
              </span>
              <span
                aria-hidden="true"
                className={
                  'flex h-[28px] w-[48px] flex-none items-center rounded-full p-[3px] ' +
                  (hidden
                    ? 'bg-surface-6 shadow-[inset_0_0_0_1.5px_var(--ds-border-input)]'
                    : 'bg-brand-cta')
                }
              >
                <span
                  className={
                    'size-[22px] rounded-full bg-on-brand transition-transform ' +
                    (hidden ? '' : 'translate-x-[20px]')
                  }
                />
              </span>
            </button>

            {/* Un ajust de privacitat que sembla desat i no ho és és la pitjor mena
            de fallada silenciosa: l'interruptor torna a activar-se en la
            següent renderització i res no diu per què. */}
            {hide.isError ? (
              <p role="alert" className="pt-4 text-md font-bold text-error [text-wrap:pretty]">
                {t(errorKey(hide.error))}
              </p>
            ) : null}
          </>
        )}

        <NavRow to="/perfil/editar" title={t('profile.settings.photo')} sub={photoSub} />

        {/* Fila pròpia perquè qui ja hi era no torna a passar per l'alta i no
            sabria que hi ha Instagram. */}
        <NavRow
          to="/perfil/editar"
          title={t('profile.settings.instagram')}
          sub={
            profile?.instagram == null || profile.instagram === ''
              ? t('profile.settings.instagramNone')
              : `@${profile.instagram}`
          }
          truncate
        />

        <Tria
          label={t('language.label')}
          options={SUPPORTED_LOCALES.map((code) => ({
            value: code,
            label: t(`language.${code}`),
            lang: code,
          }))}
          value={locale}
          onPick={(code) => {
            void i18n.changeLanguage(code)
          }}
        />

        <Tria
          label={t('profile.settings.theme.label')}
          options={TEMES.map((value) => ({ value, label: t(`profile.settings.theme.${value}`) }))}
          value={tema}
          onPick={(next) => {
            triaTema(next)
            setTema(next)
          }}
          sub={tema === 'auto' ? t('profile.settings.theme.autoSub') : undefined}
        />

        <AvisosMobilRow />

        {/* Es filtra ella sola: sense res a què hagis dit que sí, no hi surt. */}
        <MyCalendarRow />

        {/* Aquí a baix i no a la capçalera: al perfil s'hi arriba quan ja s'ha
            entrat, i qui vulgui llegir-ho abans de donar res ho té a la porta i
            a l'alta. Aquestes dues files són perquè es pugui rellegir. */}
        <NavRow to={PRIVACY_PATH} title={t('legal.privacy')} sub={t('legal.privacySub')} />

        <NavRow to={TERMS_PATH} title={t('legal.terms')} sub={t('legal.termsSub')} />

        {pending === null ? (
          <button
            type="button"
            disabled={closing}
            onClick={() => void askSignOut()}
            className="cursor-pointer border-0 bg-transparent p-0 pt-9 pb-4 text-base font-bold text-fg underline underline-offset-2"
          >
            {t('actions.signOut')}
          </button>
        ) : (
          <Confirm
            className="pt-9 pb-4"
            cta={t('profile.signOutPending.anyway')}
            cancel={t('profile.signOutPending.wait')}
            busy={closing}
            onConfirm={() => void signOut()}
            onCancel={() => {
              setPending(null)
            }}
          >
            <p className="text-sm-lo text-fg-muted-lo [text-wrap:pretty]">
              {t('profile.signOutPending.warn', { count: pending })}
            </p>
          </Confirm>
        )}

        <p className="pb-6 text-sm-lo text-fg-muted-lo [text-wrap:pretty]">{t('profile.footer')}</p>
      </section>
    </main>
  )
}

/** `mark_badges_seen` va quan l'adhesiu ja s'ha enganxat, no abans. */
function Adhesius({ attended }: { readonly attended: number | undefined }) {
  const { t } = useTranslation()
  const userId = useUserId()
  const client = useQueryClient()
  const [open, setOpen] = useState<BadgeCard | null>(null)
  const [stuck, setStuck] = useState(false)
  const lands = useRef<HTMLSpanElement>(null)
  const badges = useQuery({ queryKey: badgeKeys.mine(userId), queryFn: fetchMyBadges })

  const rows = badges.data ?? []
  const earned = new Set(rows.map((row) => row.codi))
  const have = CATALOGUE.filter((card) => isEarned(card, earned))
  const missing = CATALOGUE.filter((card) => !isEarned(card, earned))
  const newest = stuck ? undefined : rows.find((row) => row.nova)
  const newCard = newest === undefined ? null : cardOf(newest.codi)

  const stick = useCallback(
    (from: DOMRect | null) => {
      setStuck(true)
      void markBadgesSeen()
        .then(() => {
          client.setQueryData<BadgeRow[]>(badgeKeys.mine(userId), (all) =>
            all?.map((row) => ({ ...row, nova: false })),
          )
        })
        // Si no ha arribat, la pròxima vegada es torna a ensenyar. No passa res.
        .catch(() => undefined)
      const node = lands.current
      if (node === null || from === null) return
      node.scrollIntoView({ block: 'center', behavior: 'instant' })
      const to = node.getBoundingClientRect()
      const x = from.left + from.width / 2 - (to.left + to.width / 2)
      const y = from.top + from.height / 2 - (to.top + to.height / 2)
      node.style.position = 'relative'
      node.style.zIndex = '1'
      move(
        node,
        [
          {
            transform: `translate(${String(x)}px, ${String(y)}px) scale(${String(from.width / to.width)})`,
          },
          { transform: 'scale(1.12)', offset: 0.62 },
          { transform: 'scale(0.95)', offset: 0.8 },
          { transform: 'none' },
        ],
        { length: 'expr' },
      )
    },
    [client, userId],
  )

  // El lloc que ocuparà, amb el plafó ja pintat: tot el de sota baixava de cop quan
  // arribaven, i era el salt més gran de l'app.
  if (badges.isPending) {
    return (
      <>
        <Plafo title={t('badges.mine')} count="" cards={[]} earned={earned}>
          <div className="h-[262px]" />
        </Plafo>
        <div className="h-[356px]" />
      </>
    )
  }
  if (badges.data === undefined) return null

  return (
    <>
      <Plafo
        title={t('badges.mine')}
        count={String(have.length)}
        cards={have}
        earned={earned}
        onOpen={setOpen}
        newest={newCard === null ? undefined : { key: newCard.key, ref: lands }}
      >
        {have.length === 0 ? (
          <p className="mt-5 text-lg leading-[1.4] [text-wrap:pretty]">{t('badges.stripEmpty')}</p>
        ) : null}
      </Plafo>
      {missing.length === 0 ? null : (
        <section className={`pt-10 ${GUTTER}`}>
          <h2 className="display mb-4 text-d-s">{t('badges.missing')}</h2>
          <Falten
            cards={missing.slice(0, 3)}
            earned={earned}
            hint={(card) => hintOf(card, attended, t)}
            onOpen={setOpen}
          />
          <Link
            to="/perfil/insignies"
            className="inline-flex min-h-[44px] items-center border-0 text-lg font-bold text-fg underline decoration-2 underline-offset-4"
          >
            {t('badges.all')}
          </Link>
        </section>
      )}

      {open === null ? null : (
        <BadgeSheet
          card={open}
          rows={rows.filter((row) => open.codes.some((code) => code === row.codi))}
          attended={attended}
          onClose={() => {
            setOpen(null)
          }}
        />
      )}
      {newCard === null ? null : <AdhesiuNou card={newCard} earned={earned} onStick={stick} />}
    </>
  )
}

/** Un bloc que hi és per a qui el busca. */
function Plegat({
  title,
  className = '',
  children,
}: {
  readonly title: string
  readonly className?: string
  readonly children: ReactNode
}) {
  return (
    <div className={className}>
      <details className="group border-b-[3px] border-fg pb-5">
        <summary className="eyebrow flex min-h-[44px] cursor-pointer list-none items-center justify-between [&::-webkit-details-marker]:hidden">
          {title}
          <span aria-hidden="true" className="text-d-sm group-open:rotate-45">
            +
          </span>
        </summary>
        {children}
      </details>
    </div>
  )
}

/** Una fila d'ajustos amb totes les opcions a la vista. */
function Tria<T extends string>({
  label,
  options,
  value,
  onPick,
  sub,
}: {
  readonly label: string
  readonly options: readonly {
    readonly value: T
    readonly label: string
    readonly lang?: string
  }[]
  readonly value: T
  readonly onPick: (value: T) => void
  readonly sub?: string | undefined
}) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id} className={`${ROW} flex-wrap`}>
      <span className="flex-1">
        <span id={id} className="block text-base font-semibold">
          {label}
        </span>
        {sub === undefined ? null : (
          <span className="mt-[3px] block text-sm-lo text-[var(--ds-text-muted-lo)]">{sub}</span>
        )}
      </span>
      <div className="flex min-w-0 flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.value}
            lang={option.lang}
            type="button"
            aria-pressed={option.value === value}
            onClick={() => {
              onPick(option.value)
            }}
            className={
              'min-h-[44px] border-0 bg-transparent px-3 text-md font-bold ' +
              (option.value === value
                ? 'text-brand-label underline decoration-[3px] underline-offset-[6px]'
                : 'text-fg-muted')
            }
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}
