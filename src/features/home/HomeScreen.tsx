import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { FailedNotice } from '@/features/checkin/FailedNotice'
import { useFailedCheckin } from '@/features/checkin/useFailedCheckin'
import { PendingLine } from '@/features/checkin/PendingLine'
import { checkinWindow, isOpen } from '@/features/checkin/window'
import { CartellDe } from '@/features/event/CartellDe'
import { Resposta } from '@/features/event/Resposta'
import { Destapa, Full, Tapat } from '@/features/event/Tapat'
import { InterestBlock, InterestCount } from '@/features/event/Teaser'
import { formatPrice } from '@/features/event/api'
import { segellDe } from '@/features/event/cartell'
import { countdown, countdownLabel, countdownShape } from '@/features/event/countdown'
import { eventPhase } from '@/features/event/phase'
import { textDeTapada, titolDe } from '@/features/event/reunioTapada'
import { eventTitle, titleIsHidden } from '@/features/event/title'
import { useCua } from '@/features/event/useCua'
import { useRevealed } from '@/features/event/useRevealed'
import { enlaira } from '@/features/event/vol'
import { InstallCard } from '@/features/install/InstallCard'
import { ExitPhotoCard } from '@/features/photos/ExitPhotoCard'
import { useExitOffer } from '@/features/photos/useExitOffer'
import { PendingNote } from '@/features/session/PendingNote'
import { type Access, accessOf } from '@/features/session/access'
import { isJunta } from '@/features/session/useMyProfile'
import { formatDateTime, formatDayNumber, formatOrdinal } from '@/i18n/format'
import { INTL_LOCALE, type Locale, toLocale } from '@/i18n/locales'
import { useStalled } from '@/lib/useAvailability'
import { useNow } from '@/lib/useNow'
import { useOnline } from '@/lib/useOnline'
import { Avatar } from '@/ui/Avatar/Avatar'
import { Cares } from '@/ui/Avatar/Cares'
import { Button } from '@/ui/Button/Button'
import { tintaDe } from '@/ui/Cartell/tinta'
import { useCovers } from '@/ui/Cover/useCovers'
import { Wordmark } from '@/ui/Logo/Logo'
import { Nota } from '@/ui/Nota/Nota'
import { useFoto } from '@/ui/useFoto'
import { Skeleton } from '@/ui/Skeleton/Skeleton'

import { type EventRow, placesLeft } from './api'
import { type AnswersState, homeCta } from './answer'
import { movementLine } from './movementLine'
import { Escoles } from './Escoles'
import { type EventSummary, gentDe, hiEs, summaryOf } from './summary'
import { type Home, useHome } from './useHome'

/**
 * A dalt, el pla que ve amb les tres respostes, visible sencer a la primera pantalla.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

/** Els dos candidats a ocupar l'únic lloc que hi ha sobre el cartell. */
type HomeNotice = 'failed' | 'exit'

/** Un dit que ja baixava quan ha canviat el cartell no pot contestar el nou. */
const CANVI_MS = 700

/** Cert mentre el pla de dalt acaba de deixar el lloc a un altre. */
function useAcabatDeCanviar(id: string | null): boolean {
  const [assentat, setAssentat] = useState(id)
  if (assentat === null && id !== null) setAssentat(id)
  const canviant = assentat !== null && id !== assentat
  useEffect(() => {
    if (!canviant) return
    const timer = window.setTimeout(() => {
      setAssentat(id)
    }, CANVI_MS)
    return () => {
      window.clearTimeout(timer)
    }
  }, [canviant, id])
  return canviant
}

export function HomeScreen() {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  // Un pla revelat que havies demanat passa al davant fins que el contestis.
  const revealed = useRevealed()
  const home = useHome(revealed?.id)
  const now = useNow()

  // Un perfil pendent rep llistes buides, no errors: el que en depèn no es pinta.
  const access = accessOf(home.profile)
  const answers: AnswersState = home.answersLoading
    ? 'waiting'
    : home.answersUnavailable
      ? 'unavailable'
      : 'known'
  const { closed } = access

  // Menys si n'hi ha un en marxa: aquest és per a ara, i l'altre pot esperar.
  const ara =
    home.hero !== null && eventPhase(home.hero.starts_at, home.hero.ends_at, now) === 'live'
  // La llista pot ser d'abans de la revelació i dur-lo encara tapat: val el destapat.
  const events = [...(home.hero === null ? [] : [home.hero]), ...home.rest].map((e) =>
    e.id === revealed?.id && titleIsHidden(e.titulo) ? revealed : e,
  )
  if (revealed !== null && !events.some((e) => e.id === revealed.id)) events.push(revealed)
  // El que ja s'ha tocat es queda a dalt fins que se'n surti: la revelació pot arribar
  // amb la resposta a mig enviar, i el resguard sortiria amb el nom d'un altre pla.
  const [tocat, setTocat] = useState<string | null>(null)
  const hero = events.find((e) => e.id === tocat) ?? (ara ? home.hero : (revealed ?? home.hero))
  const rest = events.filter((e) => e.id !== hero?.id)
  const canviant = useAcabatDeCanviar(hero?.id ?? null)
  // Sense el resum d'aquest pla no se sap ni quantes places queden ni què vas dir: no
  // és un zero, és que encara no ha arribat.
  const falta = hero !== null && answers === 'known' && !hiEs(home.summaries, hero.id)
  const encallat = useStalled(falta)
  const respostes: AnswersState = falta
    ? encallat
      ? 'unavailable'
      : 'waiting'
    : canviant && answers === 'known'
      ? 'waiting'
      : answers

  // Una sola ronda de signatura per a totes les portades de la pantalla, en lloc
  // d'una per imatge. Els buckets són privats, així que una ruta guardada no
  // és una URL.
  const pathOf = (e: EventRow | null | undefined) =>
    e == null || titleIsHidden(e.titulo) ? null : e.cover_url
  const covers = useCovers([pathOf(hero), ...rest.map(pathOf), pathOf(home.previous)])
  const cover = (e: EventRow | null | undefined) => covers.data?.get(pathOf(e) ?? '') ?? null

  const senseSignar = pathOf(hero) !== null && cover(hero) === null
  const massa = useStalled(senseSignar, 0, 5_000)

  // Un de sol per damunt del cartell, per ordre: una nit que no va comptar pesa
  // més que una foto que encara es pot fer aquesta nit. L'altre no desapareix:
  // baixa just sota les tires.
  const failed = useFailedCheckin() !== undefined
  const exitOffer = useExitOffer(home.previous ?? null) !== null
  const notices = ([failed && 'failed', exitOffer && 'exit'] as const).filter(
    (kind): kind is HomeNotice => kind !== false,
  )
  const notice = (kind: HomeNotice) =>
    kind === 'failed' ? (
      <FailedNotice key={kind} />
    ) : (
      <div key={kind} className={`${GUTTER} pb-9`}>
        <ExitPhotoCard event={home.previous ?? null} />
      </div>
    )

  return (
    <main className="with-tabbar min-h-dvh bg-app">
      <Header home={home} />
      <h1 className="sr-only">{t('paret.title')}</h1>

      {notices.slice(0, 1).map(notice)}

      {/* L'estat buit és una afirmació sobre el calendari. No es pot fer mentre la
            petició que l'hauria omplert és justament la que ha fallat. */}
      {home.isError ? (
        <div className="px-[12px] pt-6">
          <Nota
            alerta
            titol={t(home.messageKey)}
            accio={
              <Button variant="secondary" onClick={home.refetch}>
                {t('actions.retry')}
              </Button>
            }
          />
        </div>
      ) : hero !== null ? (
        <Gran
          key={hero.id}
          event={hero}
          foto={cover(hero)}
          summary={summaryOf(home.summaries, hero.id)}
          access={access}
          answers={respostes}
          onRetry={home.retryAnswers}
          onToca={() => {
            setTocat(hero.id)
          }}
          destapa={hero.id === revealed?.id}
          locale={locale}
          now={now}
        />
      ) : home.isPending ? (
        <GranSkeleton />
      ) : (
        <div className="px-[12px] pt-6">
          <Nota
            titol={t('home.empty.title')}
            accio={
              <Link
                to="/idees"
                className="inline-flex min-h-[44px] items-center text-lg font-bold text-fg underline decoration-2 underline-offset-4"
              >
                {t('ideas.title')}
              </Link>
            }
          />
        </div>
      )}

      {/* Els que han perdut el torn. Segueixen sent visibles i segueixen sent
          certs; el que no fan és competir amb la decisió de la nit. */}
      {notices.slice(1).map(notice)}

      {home.isPending || home.isError || rest.length === 0 ? null : (
        <Mur
          events={rest}
          summaries={home.summaries}
          cover={cover}
          locale={locale}
          now={now}
          closed={closed || answers !== 'known'}
        />
      )}
      <InstallCard />

      {home.previous ? (
        <Record
          event={home.previous}
          summary={summaryOf(home.summaries, home.previous.id)}
          closed={closed}
          foto={cover(home.previous)}
          espera={home.isPending || (senseSignar && !massa)}
        />
      ) : null}
      {home.isPending ? null : <Escoles home={home} closed={closed} />}
    </main>
  )
}

// ── la capçalera ────────────────────────────────────────────────────────────

/** A la capçalera, només la marca, tu i els avisos d'estat. */
function Header({ home }: { readonly home: Home }) {
  const { t } = useTranslation()
  const online = useOnline()

  return (
    <header
      className={`sticky top-[var(--ds-sticky-top)] z-20 flex min-h-[calc(var(--ds-safe-top-min)+58px)] items-center justify-between gap-6 bg-app pt-[var(--ds-safe-top-min)] pb-5 ${GUTTER}`}
    >
      <Wordmark size={54} className="shrink-0" />
      <div className="min-w-0 flex-1">
        {online ? null : (
          <p
            role="status"
            className="flex items-center gap-3 text-sm font-bold text-[var(--ds-warning-deep)]"
          >
            <span
              aria-hidden="true"
              className="size-[7px] flex-none rounded-full bg-[var(--ds-warning-deep)]"
            />
            {t('state.offline')}
          </p>
        )}
        {/* La cua no és un avís sinó un estat, com el «sense connexió» de
            sobre, amb qui ja comparteix el punt ambre. */}
        <PendingLine className="mt-1" />
      </div>
      {isJunta(home.profile) ? (
        <Link
          to="/junta"
          className="inline-flex min-h-[44px] flex-none items-center text-lg font-bold text-fg underline decoration-2 underline-offset-4"
        >
          {t('home.junta')}
        </Link>
      ) : null}
      <Link
        to="/perfil"
        aria-label={t('nav.profile')}
        className="-m-1 flex-none rounded-full p-1 no-underline"
      >
        <Avatar src={home.profile?.avatar_url ?? null} size={44} />
      </Link>
    </header>
  )
}

// ── el pla de dalt ──────────────────────────────────────────────────────────

function Gran({
  event,
  foto,
  summary,
  access,
  answers,
  onRetry,
  onToca,
  destapa,
  locale,
  now,
}: {
  readonly event: EventRow
  readonly foto: string | null
  readonly summary: EventSummary
  readonly access: Access
  readonly answers: AnswersState
  readonly onRetry: () => void
  /** S'ha posat el dit a les tires. */
  readonly onToca: () => void
  /** S'acaba de poder dir, i l'havies demanat. */
  readonly destapa: boolean
  readonly locale: Locale
  readonly now: number
}) {
  const { t } = useTranslation()
  const { closed } = access
  const { mine, going, attended, faces } = summary
  // Sense accés les assistències no es poden llegir i `going` és zero per
  // força: les places que en sortirien serien totes les de l'esdeveniment.
  const left = closed || answers !== 'known' ? null : placesLeft(event, going)
  const gent = closed || answers !== 'known' ? null : gentDe(summary, event.plazas)
  const cua = useCua(event.id, !closed && (event.plazas !== null || mine === 'espera'))
  const link = `/esdeveniment/${event.id}`

  // Un pla tapat no té res a contestar: hi ha el full, el temps que falta i
  // «avisa'm», que porta la seva pròpia explicació.
  if (event.tipo === 'reunio' && titleIsHidden(event.titulo)) {
    return (
      <Link to={link} className="block px-[12px] pt-6 no-underline">
        <Nota as="h2" titol={titolDe(event, t)}>
          <p className="font-bold">{formatDateTime(new Date(event.starts_at), locale)}</p>
          <p className="mt-2">{textDeTapada(event, locale, t)}</p>
        </Nota>
      </Link>
    )
  }

  if (titleIsHidden(event.titulo)) {
    const label =
      event.reveal_at === null ? null : countdownLabel(countdownShape(countdown(event.reveal_at)))
    return (
      <section>
        <Link to={link} className="block no-underline">
          <div data-tinta="negre" className="tapat cartell-gran">
            <Full event={event} />
          </div>
        </Link>
        <div className={GUTTER}>
          {label === null ? null : (
            <div className="flex items-end justify-between gap-7 pt-8">
              <div className="min-w-0">
                <p className="text-sm font-bold text-unknown">{t('event.teaser.willBeKnown')}</p>
                <p className="display tabular mt-2 text-d-s">{t(label.key, label.vars)}</p>
              </div>
              <InterestCount eventId={event.id} />
            </div>
          )}
          {closed ? (
            <PendingNote className="pt-8" />
          ) : (
            <InterestBlock eventId={event.id} size="hero" />
          )}
        </div>
      </section>
    )
  }

  const price =
    event.tipo === 'reunio'
      ? null
      : (formatPrice(event.precio_cents, INTL_LOCALE[locale]) ?? t('event.facts.free'))
  // Amb la finestra oberta la tira porta a `#soc-aqui`.
  const cta = homeCta(
    mine,
    event.tipo !== 'reunio' && isOpen(checkinWindow(event.starts_at, event.ends_at), now),
    answers,
    eventPhase(event.starts_at, event.ends_at, now) === 'live',
  )

  return (
    <section>
      {destapa ? (
        <p role="status" className="sr-only">
          {t('event.revealed.now')}
        </p>
      ) : null}
      <Link
        to={link}
        onClick={(e) => {
          enlaira(e, { event, foto, mine, left, gent })
        }}
        className="block no-underline"
      >
        <CartellDe
          as="h2"
          event={event}
          foto={foto}
          mine={mine}
          left={left}
          now={now}
          alt={0.86}
          prioritat
          className="cartell-gran"
          gent={gent}
        >
          {event.ubicacion === null && price === null ? null : (
            <p className="cartell-peu">
              <span className="min-w-0 [overflow-wrap:anywhere]">{event.ubicacion}</span>
              <span className="flex-none">{price}</span>
            </p>
          )}
          {destapa ? <Destapa event={event} /> : null}
        </CartellDe>
      </Link>

      {access.closed ? null : cta === 'checkin' || mine === 'asistio' ? (
        <SocAqui event={event} dins={mine === 'asistio'} attended={attended} />
      ) : (
        <div onPointerDownCapture={onToca} onClickCapture={onToca}>
          <Resposta
            event={event}
            summary={summary}
            left={left}
            answers={left !== null && cua.carregant ? 'waiting' : answers}
            position={cua.posicio === null ? null : formatOrdinal(cua.posicio, locale)}
            meToca={cua.meToca}
            esperant={cua.esperant}
            onRetry={onRetry}
          />
        </div>
      )}

      <div className={`${GUTTER} pt-8`}>
        {closed ? (
          // Una baixa no té res que bescanviar: sense línia, i sense secció buida.
          access.pending ? (
            <PendingNote />
          ) : null
        ) : answers !== 'known' ? (
          <div className="h-[40px]" />
        ) : (
          <div className="flex items-center gap-6">
            <Cares faces={faces} size={38} max={4} className="flex-none" />
            <p className="text-base leading-[1.35] font-semibold [text-wrap:pretty]">
              {[
                going === 0 ? null : t('event.whoComes', { count: going }),
                left === null || left === 0 ? null : t('home.places.left', { count: left }),
                left === 0 && segellDe(mine, left) !== 'ple' ? t('event.full') : null,
              ]
                .filter((part): part is string => part !== null)
                .map((part) => `${part}.`)
                .concat(
                  // Amb gent esperant, el que queda no és per a qui arriba ara.
                  left && cua.esperant && (mine === null || mine === 'potser' || mine === 'no')
                    ? t('event.leftQueue', { count: cua.esperant })
                    : [],
                )
                .join(' ')}
              {summary.recent_total > 0 ? (
                <span className="block text-md font-medium text-fg-muted">
                  {movementLine(summary.recent, summary.recent_total, t)}
                </span>
              ) : null}
            </p>
          </div>
        )}
      </div>
    </section>
  )
}

/** Mentre dura la festa, una sola tira: ja hi ets? */
function SocAqui({
  event,
  dins,
  attended,
}: {
  readonly event: EventRow
  readonly dins: boolean
  readonly attended: number
}) {
  const { t } = useTranslation()
  return (
    <div data-tinta={tintaDe(event.tipo)} className="tires-caixa">
      <div className="tires" data-tires="1">
        <Link
          to={`/esdeveniment/${event.id}${dins ? '' : '#soc-aqui'}`}
          data-gran
          data-feta={dins || undefined}
          className="tira-forat no-underline"
        >
          {dins ? (
            <span className="tira-rastre">
              <span>{t('paret.in')}</span>
              <small>{t('paret.inSub')}</small>
            </span>
          ) : null}
          <span aria-hidden={dins || undefined} className="tira">
            {attended === 0 ? null : <small>{t('paret.already', { count: attended })}</small>}
            <span>{t('checkin.here')}</span>
          </span>
        </Link>
      </div>
    </div>
  )
}

/** La silueta, en color paper perquè encara no se sap la tinta. */
function GranSkeleton() {
  return (
    <Skeleton>
      <div data-tinta="paper" className="cartell-gran animate-pulse bg-surface-3" />
      <div data-tinta="paper" className="tires-caixa">
        <div className="tires">
          {[0, 1, 2].map((i) => (
            <div key={i} className="tira-forat">
              <span className="tira" />
            </div>
          ))}
        </div>
      </div>
      <div className="h-[72px]" />
    </Skeleton>
  )
}

// ── la resta de la paret ────────────────────────────────────────────────────

/** Cada cartell va a la columna més curta, en ordre de data. */
function Mur({
  events,
  summaries,
  cover,
  locale,
  now,
  closed,
}: {
  readonly events: readonly EventRow[]
  readonly summaries: readonly EventSummary[]
  readonly cover: (e: EventRow) => string | null
  readonly locale: Locale
  readonly now: number
  readonly closed: boolean
}) {
  const { t } = useTranslation()
  const columnes: [EventRow[], EventRow[]] = [[], []]
  const alcades: [number, number] = [0, 0]
  for (const event of events) {
    const i = alcades[0] <= alcades[1] ? 0 : 1
    columnes[i].push(event)
    alcades[i] +=
      event.tipo === 'reunio'
        ? 0.7
        : titleIsHidden(event.titulo)
          ? 1.5
          : event.cover_url
            ? 1.6
            : 1.3
  }

  return (
    <section className="pt-12">
      <h2 className={`display mb-6 text-d-s ${GUTTER}`}>{t('paret.more')}</h2>
      <div className="mur">
        {columnes.map((columna, i) =>
          columna.length === 0 ? null : (
            <ul key={i}>
              {columna.map((event) => {
                const resum = summaryOf(summaries, event.id)
                const { mine, going } = resum
                const sap = !closed && hiEs(summaries, event.id)
                const left = sap ? placesLeft(event, going) : null
                const gent = sap ? gentDe(resum, event.plazas) : null
                const foto = cover(event)
                return (
                  <li key={event.id}>
                    <Link
                      to={`/esdeveniment/${event.id}`}
                      onClick={(e) => {
                        enlaira(e, { event, foto, mine, left, gent })
                      }}
                      className="block no-underline"
                    >
                      {event.tipo === 'reunio' ? (
                        <span className="nota">
                          <span className="block">
                            {formatDateTime(new Date(event.starts_at), locale)}
                          </span>
                          <b className="my-2 block text-xl leading-[1.2] [overflow-wrap:anywhere]">
                            {titolDe(event, t)}
                          </b>
                          {titleIsHidden(event.titulo)
                            ? textDeTapada(event, locale, t)
                            : event.ubicacion}
                          {mine === 'si' || mine === 'no' ? (
                            <span className="mt-3 block font-bold">
                              {t(mine === 'si' ? 'tires.feta.reunio' : 'tires.feta.reunioNo')}
                            </span>
                          ) : null}
                        </span>
                      ) : titleIsHidden(event.titulo) ? (
                        <>
                          <Tapat event={event} />
                          <span className="sr-only">
                            {formatDateTime(new Date(event.starts_at), locale)}
                          </span>
                        </>
                      ) : (
                        <CartellDe
                          as="h3"
                          event={event}
                          foto={foto}
                          mine={mine}
                          left={left}
                          now={now}
                          alt={foto === null ? 0.95 : 1.1}
                        />
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          ),
        )}
      </div>
    </section>
  )
}

// ── l'última vegada ─────────────────────────────────────────────────────────

/** El que ja s'ha viscut va en color i sense cap tinta a sobre. */
function Record({
  event,
  summary,
  closed,
  foto,
  espera,
}: {
  readonly event: EventRow
  readonly summary: EventSummary
  readonly closed: boolean
  readonly foto: string | null
  /** La foto de dalt encara no s'ha demanat. */
  readonly espera: boolean
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const { attended, mine } = summary
  const link = `/esdeveniment/${event.id}`
  const { ref, src } = useFoto<HTMLImageElement>(foto, false, espera)

  return (
    <section className="pt-12">
      <Link to={link} className="block text-fg no-underline">
        {foto === null ? (
          <div data-tinta="paper" className="relative h-[120px] overflow-hidden bg-[var(--paper)]">
            <span
              aria-hidden="true"
              className="cartell-dia text-[180px]!"
              data-dia={formatDayNumber(new Date(event.starts_at), locale)}
            />
          </div>
        ) : (
          <img
            ref={ref}
            src={src}
            alt=""
            className="h-[min(270px,64vw)] w-full bg-surface-3 object-cover"
            loading="lazy"
            decoding="async"
          />
        )}
        <h2 className={`display pt-7 text-d-s [overflow-wrap:anywhere] ${GUTTER}`}>
          {eventTitle(event.titulo)}
        </h2>
      </Link>
      <div className={GUTTER}>
        {!closed && attended > 0 ? (
          <p className="mt-3 text-lg text-fg-secondary">{t('paret.record', { count: attended })}</p>
        ) : null}
        {mine === 'asistio' ? (
          <Link
            to={`${link}/fotos`}
            className="inline-flex min-h-[44px] items-center text-lg font-bold text-fg underline decoration-2 underline-offset-4"
          >
            {t('paret.photos')}
          </Link>
        ) : null}
      </div>
    </section>
  )
}
