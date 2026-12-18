import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { FailedNotice } from '@/features/checkin/FailedNotice'
import { useFailedCheckin } from '@/features/checkin/useFailedCheckin'
import { PendingLine } from '@/features/checkin/PendingLine'
import { ComebackLine } from '@/features/profile/ComebackLine'
import { useComeback } from '@/features/profile/useComeback'
import { firstName } from '@/features/session/profile'
import { accessOf } from '@/features/session/access'

import {
  daysUntil,
  formatDayNumber,
  formatMonthShort,
  formatOrdinal,
  formatTime,
} from '@/i18n/format'
import { INTL_LOCALE, type Locale, toLocale } from '@/i18n/locales'
import { formatPrice } from '@/features/event/api'
import { countdown, countdownLabel, countdownShape } from '@/features/event/countdown'
import { RevealedCard } from '@/features/event/RevealedCard'
import { InterestCount } from '@/features/event/Teaser'
import { eventTitle, titleIsHidden } from '@/features/event/title'
import { InstallCard } from '@/features/install/InstallCard'
import { ExitPhotoCard } from '@/features/photos/ExitPhotoCard'
import { useExitOffer } from '@/features/photos/useExitOffer'
import type { Escola } from '@/lib/model'
import { useOnline } from '@/lib/useOnline'
import { Avatar } from '@/ui/Avatar/Avatar'
import { useCovers } from '@/ui/Cover/useCovers'
import { Wordmark } from '@/ui/Logo/Logo'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { type EventRow, placesLeft } from './api'
import type { AnswersState } from './answer'
import { CallToAction } from './CallToAction'
import { HomeHero, HomeHeroSkeleton } from './HomeHero'
import { type EventSummary, summaryOf } from './summary'
import { type Home, useHome } from './useHome'

/**
 * The next decision sits directly below the association and account status.
 * The ranking and past activity can load without delaying it.
 */
const GUTTER = 'px-[var(--ds-gutter)]'

/** Els dos candidats a ocupar l'únic lloc que hi ha sobre el hero. */
type HomeNotice = 'failed' | 'exit'
const EYEBROW_TIGHT = 'eyebrow text-fg-muted'

export function HomeScreen() {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const home = useHome()
  // One signing round trip for every cover on the screen, rather than one per
  // picture. The buckets are private, so a stored path is not a URL.
  const heroPath = titleIsHidden(home.hero?.titulo) ? null : (home.hero?.cover_url ?? null)
  const previousPath = titleIsHidden(home.previous?.titulo)
    ? null
    : (home.previous?.cover_url ?? null)
  const covers = useCovers([heroPath, previousPath])

  // Approved yet? A pending profile can read the calendar — that is what the
  // door promises them — but every write and every list of names is still
  // closed, and the lists come back empty rather than failing. Whatever is
  // counted from them has to stay off the screen: «hi van 0» and «queden 30
  // places» are not what the calendar says, they are what a closed door shows.
  const access = accessOf(home.profile)
  const answers: AnswersState = home.answersLoading
    ? 'waiting'
    : home.answersUnavailable
      ? 'unavailable'
      : 'known'
  const { closed } = access

  // Cada tasca hi va afegir el seu avís i cadascun és correcte pel seu compte;
  // junts empenyien la foto de l'esdeveniment i el CTA sota la línia de plegat
  // d'un iPhone SE. Els dos segons que ha de costar decidir la nit són
  // exactament el que es trencava.
  //
  // Un de sol per damunt del hero, per ordre: una nit que no va comptar pesa
  // més que una foto que encara es pot fer aquesta nit. L'altre no desapareix:
  // baixa just sota el CTA.
  //
  // Eren tres. El de «encara ets a la llista d'espera» era el que menys hi
  // pintava aquí: és un estat que dura setmanes i val a totes les pantalles,
  // no una cosa que hagi passat avui, i perdia el torn contra un fitxatge
  // fallat justament perquè no competia en la mateixa lliga. Ara és
  // `PendingBanner`, muntat a `TabLayout`.
  const failed = useFailedCheckin() !== undefined
  const exitOffer = useExitOffer(home.previous ?? null) !== null
  const notices = ([failed && 'failed', exitOffer && 'exit'] as const).filter(
    (kind): kind is HomeNotice => kind !== false,
  )

  const notice = (kind: HomeNotice) =>
    kind === 'failed' ? (
      <FailedNotice key={kind} />
    ) : (
      <div key={kind} className={GUTTER}>
        <ExitPhotoCard event={home.previous ?? null} />
      </div>
    )

  return (
    <div className="with-tabbar min-h-dvh bg-app">
      <Header home={home} />

      {/* Abans del hero i no entre els avisos. Els tres candidats de `notices`
          es barallen per l'únic lloc que hi ha *sobre* el hero; això és la
          resposta a una cosa que aquesta persona va demanar explícitament, i
          per això té el seu propi lloc i no cap regla de prioritat. */}
      <RevealedCard heroId={home.hero?.id} canAnswer={!closed} />

      {notices.slice(0, 1).map(notice)}

      {home.isError ? (
        <ErrorPanel
          message={t(home.messageKey)}
          onRetry={home.refetch}
          label={t('actions.retry')}
        />
      ) : null}

      {/* The empty state is a claim about the calendar. It cannot be made while
          the request that would have filled it is the thing that failed. */}
      {home.isError ? null : home.hero ? (
        <>
          <Link to={`/esdeveniment/${home.hero.id}`} className="block">
            <HomeHero
              title={home.hero.titulo}
              start={new Date(home.hero.starts_at)}
              locale={locale}
              coverUrl={covers.data?.get(heroPath ?? '') ?? null}
              hasCover={heroPath !== null}
            />
          </Link>
          <Places
            event={home.hero}
            summaries={home.summaries}
            closed={closed}
            answers={answers}
            locale={locale}
          />
          <CallToAction
            event={home.hero}
            summaries={home.summaries}
            access={access}
            answers={answers}
            onRetry={home.retryAnswers}
          />
        </>
      ) : home.isPending ? (
        <HeroSkeleton />
      ) : (
        <NothingNext />
      )}

      {/* Els que han perdut el torn. Segueixen sent visibles i segueixen sent
          certs; el que no fan és competir amb la decisió de la nit. */}
      {notices.slice(1).map(notice)}

      <InstallCard />

      <RankingTeaser home={home} closed={closed} />
      {home.previous ? (
        <Recap
          event={home.previous}
          summaries={home.summaries}
          closed={closed}
          coverUrl={covers.data?.get(previousPath ?? '') ?? null}
        />
      ) : null}
      {/* Amb el calendari encara per arribar, o fallat, «Ara mateix no hi ha
          res» seria dir el que no se sap, i la secció entrava buida i es
          feia gran en arribar-hi les files: tot el que hi ha a sobre ja és al
          seu lloc, però aquesta és la que s'ho queda tot. */}
      {home.isPending || home.isError ? null : (
        <Upcoming events={home.rest} summaries={home.summaries} locale={locale} closed={closed} />
      )}
    </div>
  )
}

// ── header ──────────────────────────────────────────────────────────────────

function Header({ home }: { readonly home: Home }) {
  const { t } = useTranslation()
  const online = useOnline()
  const name = home.profile ? firstName(home.profile.nombre) : ''

  return (
    <header
      className={`sticky top-[var(--ds-sticky-top)] z-20 flex items-center justify-between gap-3 bg-app pt-[max(calc(var(--ds-safe-top)+4px),12px)] pb-6 ${GUTTER}`}
    >
      <div className="flex min-w-0 items-center gap-[10px]">
        <Wordmark size={52} className="shrink-0" />
        <div className="min-w-0">
          {/* Al lloc de la salutació i no a sobre: sense cobertura, «bona
              tarda» no és la cosa més útil que aquesta línia pot dir, i un
              rètol nou empenyeria tota la pantalla avall. Ambre, mai el
              vermell de marca, i sense cap toast. */}
          {online ? (
            name === '' ? null : (
              <p className="truncate text-xs font-semibold tracking-[0.03em] text-fg-dim">
                {t(`home.greeting.${greetingKey(new Date())}`, { name })}
              </p>
            )
          ) : (
            <p
              role="status"
              className="flex items-center gap-3 text-xs font-bold text-[var(--ds-warning-deep)]"
            >
              <span
                aria-hidden="true"
                className="size-[7px] flex-none rounded-full bg-[var(--ds-warning-deep)]"
              />
              {t('state.offline')}
            </p>
          )}
          {/* La cua no és un avís sinó un estat, com el «sense connexió» de
              sobre, amb qui ja comparteix el punt ambre. Sobre el hero només
              hi cap una cosa i no ha de ser aquesta. */}
          <PendingLine className="mt-2" />
        </div>
      </div>

      <div className="flex flex-none items-center gap-[10px]">
        {home.me ? (
          <p className="tabular flex h-[34px] items-center rounded-chip border border-border-strong px-[13px] text-md-lo font-bold">
            {t('units.points', { count: home.me.punts })}
          </p>
        ) : null}
        <Avatar src={home.profile?.avatar_url ?? null} size={38} />
      </div>
    </header>
  )
}

/**
 * Morning, afternoon or night, on the cut-offs Catalan actually uses: "bona
 * tarda" starts after lunch rather than at noon, and the small hours are still
 * "bona nit" — somebody opening the app at one in the morning on the way home
 * has not started their day.
 */
function greetingKey(now: Date): 'morning' | 'afternoon' | 'evening' {
  const hour = now.getHours()
  if (hour < 6) return 'evening'
  if (hour < 13) return 'morning'
  if (hour < 20) return 'afternoon'
  return 'evening'
}

// ── places and who is coming ────────────────────────────────────────────────

function Places({
  event,
  summaries,
  closed,
  answers,
  locale,
}: {
  readonly event: EventRow
  readonly summaries: readonly EventSummary[]
  readonly closed: boolean
  /** Sense assistències —encara o ja per sempre— ni places ni cares. */
  readonly answers: AnswersState
  readonly locale: Locale
}) {
  const { t } = useTranslation()
  const { going, faces } = summaryOf(summaries, event.id)
  // Sense accés les assistències no es poden llegir i `going` és zero per
  // força: les places que en sortirien serien totes les de l'esdeveniment.
  const left = closed ? null : placesLeft(event, going)

  const price =
    event.tipo === 'reunio'
      ? null
      : (formatPrice(event.precio_cents, INTL_LOCALE[locale]) ?? t('event.facts.free'))
  // Sense `left` el total es diu pla —«30 places»—, perquè «places de 30» només
  // s'entén darrere del número gran que no hi és.
  const size =
    event.plazas === null
      ? null
      : t(left === null ? 'home.places.total' : 'home.places.of', { total: event.plazas })
  const details = [size, event.ubicacion, price]
    .filter((p): p is string => p !== null && p !== '')
    .join(' · ')

  // Un teaser no té places a dir: no se sap ni què és. Al seu lloc hi va el
  // compte enrere i quanta gent hi està pendent, que és el que hi ha.
  if (titleIsHidden(event.titulo)) {
    if (event.reveal_at === null) return null
    const label = countdownLabel(countdownShape(countdown(event.reveal_at)))
    return (
      <section className={`flex items-end justify-between gap-[14px] pt-8 ${GUTTER}`}>
        <div className="min-w-0">
          <p className="eyebrow-sm text-unknown">{t('event.teaser.willBeKnown')}</p>
          <p className="tabular mt-3 text-d-sm leading-none font-bold">
            {t(label.key, label.vars)}
          </p>
        </div>
        <InterestCount eventId={event.id} />
      </section>
    )
  }

  return (
    <section
      className={`flex flex-wrap items-end justify-between gap-x-[14px] gap-y-4 pt-8 ${GUTTER}`}
    >
      <div className="min-w-0 flex-1 basis-[124px]">
        {/* No cap, no number. The forty-pixel figure exists to say how much
            room is left, and an event with no limit has nothing to say there —
            inventing a word for it would be the loudest thing on the screen
            saying nothing at all. */}
        {left === null ? null : answers !== 'known' ? (
          <Placeholder hole={answers === 'unavailable'}>
            <PlacesFigureSkeleton />
          </Placeholder>
        ) : (
          <p className="tabular text-d-sm leading-none font-bold">
            {left === 0 ? t('home.places.full') : t('home.places.left', { count: left })}
          </p>
        )}
        {details === '' ? null : (
          <p
            className={`text-sm font-bold text-fg-muted [overflow-wrap:anywhere] ${left === null ? '' : 'mt-[5px]'}`}
          >
            {details}
          </p>
        )}
      </div>

      {closed ? null : answers !== 'known' ? (
        <Placeholder hole={answers === 'unavailable'}>
          <GoingSkeleton />
        </Placeholder>
      ) : (
        <div className="flex flex-none items-center gap-4 pb-2">
          <div className="flex min-h-[34px] items-center">
            {faces.slice(0, 3).map((face, index) => (
              <span
                key={face.user_id}
                // Overlapping, front to back, each cut out of the background so
                // the stack reads as a stack rather than as a smear.
                className="relative rounded-full border-2 border-app [box-sizing:content-box]"
                style={{ marginLeft: index === 0 ? 0 : -11, zIndex: 3 - index }}
              >
                <Avatar src={face.avatar_url} size={30} />
              </span>
            ))}
          </div>
          <p className="text-sm font-bold text-fg-secondary">{t('home.going', { count: going })}</p>
        </div>
      )}
    </section>
  )
}

/**
 * L'esquelet, o el seu forat si no arribarà res.
 *
 * Sense assistències, «queden 30» són les places de l'esdeveniment sencer i
 * «hi van 0» és un buit, no un recompte: cap dels dos és veritat. El forat té
 * l'alçada i l'amplada que tindrien, perquè el dia que tornin no salti res.
 */
function Placeholder({
  hole,
  children,
}: {
  readonly hole: boolean
  readonly children: React.ReactNode
}) {
  return hole ? (
    <div aria-hidden="true" className="invisible">
      {children}
    </div>
  ) : (
    children
  )
}

function PlacesFigureSkeleton() {
  return (
    <Skeleton>
      <SkeletonBar w="w-[70%]" h="h-[28px]" />
    </Skeleton>
  )
}

function GoingSkeleton() {
  return (
    <Skeleton className="flex flex-none items-center gap-4 pb-2">
      <div className="flex min-h-[34px] items-center">
        {[0, 1, 2].map((index) => (
          <span
            key={index}
            className="relative rounded-full border-2 border-app [box-sizing:content-box]"
            style={{ marginLeft: index === 0 ? 0 : -11, zIndex: 3 - index }}
          >
            <SkeletonBar w="w-[30px]" h="h-[30px]" className="rounded-full" />
          </span>
        ))}
      </div>
      <SkeletonBar w="w-[52px]" h="h-[14px]" />
    </Skeleton>
  )
}

// ── the ranking strip ───────────────────────────────────────────────────────

function RankingTeaser({ home, closed }: { readonly home: Home; readonly closed: boolean }) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const comeback = useComeback(!closed)
  // Fins que arriba tot el que el bloc pot dir —rànquing, escoles i la línia
  // de «torna»— hi ha l'esquelet: el bloc entrava en tres temps i cada un
  // empenyia el recap i el calendari avall. Un pendent no hi surt mai, i
  // per a ell no s'hi reserva res.
  // Qui s'ha amagat del rànquing tampoc no hi surt mai: sense fila, el bloc
  // no es pinta, i un esquelet que després s'esfuma és un salt de 131 px.
  const hidden = home.profile?.hide_from_ranking === true
  if (!closed && !hidden && (home.rankingLoading || comeback.loading)) return <RankingSkeleton />
  if (!home.me) return null

  const mine = home.profile?.escola ?? null
  const school = mine === null ? null : (home.schools.find((s) => s.escola === mine) ?? null)
  const above =
    school === null ? null : (home.schools.find((s) => s.posicio === school.posicio - 1) ?? null)

  // What the school would need in total points to draw level, which is the
  // per-member gap multiplied back out by how many of them there are.
  const gap =
    school === null || above === null
      ? null
      : Math.max(0, Math.round((above.punts_per_membre - school.punts_per_membre) * school.membres))

  return (
    <section className={`mt-12 border-y border-surface-7 py-[18px] ${GUTTER}`}>
      <div className="flex items-end justify-between gap-6">
        <div>
          <p className={EYEBROW_TIGHT}>
            {t('home.rank.you', {
              position: formatOrdinal(home.me.posicio, locale),
              total: home.total,
            })}
          </p>
          <p className="tabular mt-[7px] text-d-lg leading-none font-bold">
            {home.me.punts}{' '}
            <span className="font-body text-xl font-bold tracking-normal text-fg-muted normal-case">
              {t('home.rank.pointsWord')}
            </span>
          </p>
        </div>

        {school ? (
          <div className="pb-[5px] text-right">
            <p className="text-sm font-bold text-brand-accent">
              {/* The subject form, with its article: "La Politècnica va 2a",
                  "L'Empresa va 2a". Catalan contracts the article against the
                  next word, so this cannot be assembled from the plain name in
                  code — each form is its own key. */}
              {t('home.rank.school', {
                school: t(`escolaSubject.${school.escola satisfies Escola}`),
                position: formatOrdinal(school.posicio, locale, 'f'),
              })}
            </p>
            {gap !== null && above ? (
              <p className="mt-[3px] text-sm-lo text-[var(--ds-text-muted-lo)]">
                {/* And the genitive: "a 340 punts d'Empresa", not "de
                    Empresa". */}
                {t('home.rank.behind', {
                  count: gap,
                  school: t(`escolaOf.${above.escola satisfies Escola}`),
                })}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      <p className="mt-6 text-md-lo text-fg-muted [text-wrap:pretty]">
        {t('home.rank.nudge')}{' '}
        <Link to="/ranquing" className="font-bold">
          {t('home.rank.link')}
        </Link>
      </p>

      {/* Sota el ganxo col·lectiu, el personal: qui fa un mes que no ve. */}
      <ComebackLine />
    </section>
  )
}

/**
 * El lloc del bloc del rànquing mentre no hi ha dades.
 *
 * L'alçada és la del bloc amb escola i sense la línia de «torna», que és el cas
 * de gairebé tothom; qui la porta fa un salt d'una línia per sota del plec.
 */
function RankingSkeleton() {
  return (
    <Skeleton className={`mt-12 min-h-[131px] border-y border-surface-7 py-[18px] ${GUTTER}`}>
      <div className="flex items-end justify-between gap-6">
        <div className="min-w-0 flex-1">
          <SkeletonBar w="w-[38%]" h="h-[11px]" />
          <SkeletonBar w="w-[34%]" h="h-[34px]" className="mt-[7px]" />
        </div>
        <div className="flex-none pb-[5px]">
          <SkeletonBar w="w-[110px]" h="h-[14px]" className="ml-auto" />
          <SkeletonBar w="w-[150px]" h="h-[13px]" className="mt-[3px] ml-auto" />
        </div>
      </div>
      <SkeletonBar w="w-[62%]" h="h-[16px]" className="mt-6" />
    </Skeleton>
  )
}

// ── last time ───────────────────────────────────────────────────────────────

function Recap({
  event,
  summaries,
  closed,
  coverUrl,
}: {
  readonly event: EventRow
  readonly summaries: readonly EventSummary[]
  readonly closed: boolean
  readonly coverUrl: string | null
}) {
  const { t } = useTranslation()
  const { attended } = summaryOf(summaries, event.id)

  return (
    <section className={`pt-[22px] ${GUTTER}`}>
      <h2 className={`${EYEBROW_TIGHT} mb-6`}>{t('home.recap.title')}</h2>
      <div className="flex items-stretch gap-[14px]">
        {coverUrl === null ? (
          <div
            aria-hidden="true"
            className="size-[104px] flex-none rounded-sm bg-[var(--ds-bg-avatar)] bg-[image:var(--ds-pattern-avatar)]"
          />
        ) : (
          <img
            src={coverUrl}
            alt=""
            className="size-[104px] flex-none rounded-sm object-cover"
            decoding="async"
          />
        )}

        <div className="flex min-w-0 flex-1 flex-col justify-between [overflow-wrap:anywhere]">
          <div>
            <p className="text-xl leading-[1.15] font-bold [text-wrap:pretty]">
              {eventTitle(event.titulo)}
            </p>
            {!closed && attended > 0 ? (
              <p className="mt-[6px] text-md-lo text-fg-muted">
                {t('home.recap.were', { count: attended })}
              </p>
            ) : null}
          </div>
          <p className="flex items-baseline gap-4">
            <span className="tabular text-3xl font-bold text-brand-accent">+{event.puntos}</span>
            <span className="text-sm font-semibold text-fg-muted">{t('home.recap.points')}</span>
          </p>
        </div>
      </div>
    </section>
  )
}

// ── what else is coming ─────────────────────────────────────────────────────

function Upcoming({
  events,
  summaries,
  locale,
  closed,
}: {
  readonly events: readonly EventRow[]
  readonly summaries: readonly EventSummary[]
  readonly locale: Locale
  readonly closed: boolean
}) {
  const { t } = useTranslation()

  return (
    <section className={`pt-[26px] ${GUTTER}`}>
      <h2 className={`${EYEBROW_TIGHT} mb-2`}>{t('home.upcoming.title')}</h2>
      <ul>
        {events.map((event) => {
          const start = new Date(event.starts_at)
          const hidden = titleIsHidden(event.titulo)
          // Mateixa fila, tres diferències: el mes en gris i no en vermell, el
          // xip «Reunió», i on hi hauria les places hi ha l'hora i els punts.
          // Una reunió no competeix amb una festa pel hero.
          const meeting = event.tipo === 'reunio'
          const left = closed ? null : placesLeft(event, summaryOf(summaries, event.id).going)
          // Mateixa fila, tres diferències: el mes en violeta i no en vermell,
          // el dia com un interrogant, i on hi hauria les places hi ha quan es
          // sabrà. Les places d'una cosa que ningú no sap què és no diuen res.
          const days =
            hidden && event.reveal_at !== null ? daysUntil(new Date(event.reveal_at)) : null
          const sub = hidden
            ? days === null
              ? (event.teaser ?? '')
              : days <= 1
                ? t('event.teaser.willKnowInOne')
                : t('event.teaser.willKnowIn', { count: days })
            : meeting
              ? [
                  event.ubicacion,
                  formatTime(start, locale),
                  event.puntos > 0 ? t('meeting.points', { punts: event.puntos }) : null,
                ]
                  .filter((part): part is string => part !== null && part !== '')
                  .join(' · ')
              : [event.teaser, left === null ? null : t('units.placesLeft', { count: left })]
                  .filter((part): part is string => part !== null && part !== '')
                  .join(' · ')

          return (
            <li key={event.id} className="border-b border-surface-5">
              <Link
                to={`/esdeveniment/${event.id}`}
                className="flex items-center gap-[14px] py-[15px] no-underline"
              >
                <div className="w-[46px] flex-none text-center">
                  <p
                    className={
                      'text-2xs font-extrabold tracking-[0.1em] uppercase ' +
                      (hidden ? 'text-unknown' : meeting ? 'text-fg-dim' : 'text-brand-accent')
                    }
                  >
                    {formatMonthShort(start, locale)}
                  </p>
                  <p
                    className={
                      'tabular text-d-sm leading-none font-bold ' + (hidden ? 'text-fg-muted' : '')
                    }
                  >
                    {hidden ? '?' : formatDayNumber(start, locale)}
                  </p>
                </div>
                <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <p
                    className={
                      'text-lg leading-[1.15] font-bold [text-wrap:pretty] ' +
                      (hidden ? 'tracking-[0.02em] text-fg-muted' : '')
                    }
                  >
                    {eventTitle(event.titulo)}
                    {meeting ? (
                      <span className="eyebrow-sm ml-4 inline-block rounded-xs border border-surface-8 px-3 py-2 align-middle text-fg-muted">
                        {t('meeting.chip')}
                      </span>
                    ) : null}
                  </p>
                  {sub === '' ? null : (
                    <p
                      className={
                        'mt-2 text-sm [text-wrap:pretty] ' +
                        (hidden ? 'font-bold text-unknown' : 'text-fg-muted')
                      }
                    >
                      {sub}
                    </p>
                  )}
                </div>
                <span aria-hidden="true" className="flex-none text-[20px] text-fg-faint">
                  ›
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
      <p className="pt-8 pb-[10px] text-sm text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
        {events.length === 0 ? t('home.upcoming.none') : t('home.upcoming.thatIsAll')}
      </p>
    </section>
  )
}

/**
 * No events at all. Since a pending profile can now read the calendar, this
 * means what it says rather than "you are not allowed to see any of this".
 */
/**
 * La silueta del hero i de les places.
 *
 * Amb cobertura dolenta —el cas d'ús real— la primera impressió de cada nit
 * era una pantalla buida amb una paraula al mig. La silueta no és decoració:
 * que arriben un títol, unes places i una acció. Fins que arriba l'esdeveniment
 * no se sap si té portada, i no es reserva l'espai d'una foto que pot no existir.
 */
function HeroSkeleton() {
  return (
    <Skeleton>
      <HomeHeroSkeleton />
      <div className={`flex items-end justify-between gap-[14px] pt-8 ${GUTTER}`}>
        <div className="min-w-0 flex-1">
          <PlacesFigureSkeleton />
          <SkeletonBar w="w-[58%]" h="h-[16px]" className="mt-[5px]" />
        </div>
        <GoingSkeleton />
      </div>
      <div className={`pt-8 ${GUTTER}`}>
        <SkeletonBar w="w-full" h="h-[56px]" />
        <SkeletonBar w="w-[72%]" h="h-[20px]" className="mt-[10px]" />
      </div>
    </Skeleton>
  )
}

function NothingNext() {
  const { t } = useTranslation()
  return (
    <section className={`pt-10 ${GUTTER}`}>
      <p className="display text-d-sm [text-wrap:balance]">{t('home.empty.title')}</p>
      <p className="mt-3 text-fg-muted [text-wrap:pretty]">{t('home.empty.body')}</p>
    </section>
  )
}

function ErrorPanel({
  message,
  onRetry,
  label,
}: {
  readonly message: string
  readonly onRetry: () => void
  readonly label: string
}) {
  return (
    <div role="alert" className={`flex items-center justify-between gap-3 py-3 ${GUTTER}`}>
      <p className="text-sm text-error [text-wrap:pretty]">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="-mr-3 min-h-[44px] flex-none px-3 text-sm font-bold text-brand-label"
      >
        {label}
      </button>
    </div>
  )
}
