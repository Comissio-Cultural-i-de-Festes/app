import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type ComponentProps, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams } from 'react-router'

import { fetchSummaries, homeKeys, placesLeft } from '@/features/home/api'
import { FACES, dayStartIso, summaryOf } from '@/features/home/summary'
import { useAnswer } from '@/features/home/useHome'
import { StreakLine } from '@/features/profile/StreakLine'
import {
  formatDateLong,
  formatDateTime,
  formatDayMonth,
  formatOrdinal,
  formatTime,
  formatWeekdayLong,
} from '@/i18n/format'
import { INTL_LOCALE, toLocale } from '@/i18n/locales'
import { type Card, loadCardImage } from '@/lib/cards'
import { useAvailability } from '@/lib/useAvailability'
import { ANSWERS, type Answer, type AttendanceState } from '@/lib/model'
import type { EventRow } from '@/lib/schema'
import { Avatar } from '@/ui/Avatar/Avatar'
import { Button, ButtonGroup } from '@/ui/Button/Button'
import { useCovers } from '@/ui/Cover/useCovers'
import { Notice } from '@/ui/Notice/Notice'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { CheckinBlock } from '@/features/checkin/CheckinBlock'
import { checkinWindow, isOpen } from '@/features/checkin/window'
import { GalleryBlock } from '@/features/gallery/GalleryBlock'
import { GimcanaLink } from '@/features/gimcana/GimcanaLink'
import { MyNightBlock } from '@/features/photos/MyNightBlock'
import { fetchNights, photoKeys } from '@/features/photos/api'
import { ShareCard } from '@/features/share/ShareCard'
import { PendingNote } from '@/features/session/PendingNote'
import { useAccess } from '@/features/session/useMyProfile'
import { RidesBlock } from '@/features/rides/RidesBlock'

import { eventKeys, fetchEvent, fetchWaitlist, formatPrice } from './api'
import { Cover, EventHeading, Fact, Places } from './detail'
import { JuntaHeader } from '@/features/junta/JuntaHeader'
import { DOOR_PHOTOS } from '@/lib/storage'
import { useSignedUrls } from '@/lib/useSignedUrls'
import { useBack } from '@/lib/useBack'

import { AnswerNote } from './AnswerNote'
import { CalendarOffer, CalendarRow } from './Calendar'
import { MeetingActa, MeetingAnswer, MeetingRoster } from './Meeting'
import { eventPhase } from './phase'
import { ViatgerBlock } from './ViatgerBlock'
import { meetingKeys } from './meetingApi'
import { BigCountdown, HiddenChip, InterestBlock } from './Teaser'
import { eventTitle, titleIsHidden } from './title'
import { whenText } from './whenText'

const GUTTER = 'px-[var(--ds-gutter)]'

/**
 * One event, at length.
 *
 * Upcoming parties put the facts and the response together. At the door, a
 * direct link takes priority, and meetings keep their own roster and acta.
 */

export function EventScreen() {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  // Qui encara és pendent no llegeix les assistències dels altres ni pot
  // contestar: tot el que en depèn queda fora de la pantalla en lloc de
  // pintar-se a zero o de fallar en prémer-ho.
  const { closed } = useAccess()
  const client = useQueryClient()
  const { id = '' } = useParams()
  const { hash: locationHash } = useLocation()
  const { onClick: goBack } = useBack()

  // One reading of the clock for the whole screen, taken once. Calling
  // Date.now() twice during a render can put "already happened" and "signed up
  // today" on opposite sides of the same midnight.
  const [now] = useState(() => new Date())
  const [justCheckedIn, setJustCheckedIn] = useState(false)

  const event = useQuery({ queryKey: eventKeys.one(id), queryFn: () => fetchEvent(id) })
  const revealHeading = useRef<HTMLHeadingElement>(null)
  const lastTitle = useRef<{ id: string; hidden: boolean } | null>(null)
  const revealedTitle = event.data?.titulo

  // Opening a known event is ordinary navigation. Only the reveal of the
  // same event during this visit gets an accent, and its title is already visible.
  useEffect(() => {
    if (revealedTitle === undefined) return
    const hidden = titleIsHidden(revealedTitle)
    const last = lastTitle.current
    lastTitle.current = { id, hidden }
    const heading = revealHeading.current
    if (heading === null) return
    if (last?.id === id && last.hidden && !hidden && document.visibilityState === 'visible') {
      heading.dataset.motionMoment = ''
    } else {
      delete heading.dataset.motionMoment
    }
  }, [id, revealedTitle])

  const view = useAvailability(event)
  // El resum i no les files: aquí es pinten cinc cares, uns recomptes i la
  // meva resposta, i la llista sencera de qui és dins té la seva pantalla.
  const desde = dayStartIso(now)
  const summaries = useQuery({
    queryKey: homeKeys.summaries([id], desde),
    queryFn: () => fetchSummaries([id], desde),
  })
  // Si el resum no arriba, no se sap quanta gent hi va ni què vaig dir: les
  // places serien les de l'esdeveniment sencer i els botons, els d'algú que no
  // ha contestat. Es pinta el que no en depèn, com l'Inici.
  const answers = useAvailability(summaries)
  const waitlist = useQuery({
    queryKey: eventKeys.waitlist(id),
    queryFn: () => fetchWaitlist(id),
  })
  const coverPath = titleIsHidden(event.data?.titulo) ? null : (event.data?.cover_url ?? null)
  const covers = useCovers([coverPath])

  const answer = useAnswer(id)

  // L'Inici hi envia amb `#soc-aqui` quan la finestra és oberta: un toc i cap
  // scroll, que és el que demana algú a la porta amb una mà lliure. L'àncora
  // no existeix fins que hi ha dades, i el bloc de fitxatge depèn també de la
  // meva resposta, així que espera les dues consultes en lloc del muntatge.
  useEffect(() => {
    if (locationHash !== '#soc-aqui') return
    document.getElementById('soc-aqui')?.scrollIntoView({ block: 'center' })
  }, [locationHash, event.isSuccess, summaries.isSuccess])

  if (view.loading) {
    return <EventSkeleton />
  }

  // Sense xarxa la consulta es posa en pausa i no falla: amb `isError` aquí,
  // obrir un enllaç a un esdeveniment sota terra era l'esquelet per sempre.
  if (view.unavailable) {
    return (
      <main
        className={`with-tabbar min-h-dvh bg-app pt-[max(calc(var(--ds-safe-top)+32px),12px)] ${GUTTER}`}
      >
        <p role="alert" className="text-lg font-bold text-error [text-wrap:pretty]">
          {t(view.messageKey)}
        </p>
        <button
          type="button"
          onClick={view.retry}
          className="-ml-2 mt-8 inline-flex min-h-[44px] items-center px-2 text-md font-bold text-brand-label"
        >
          {t('actions.retry')}
        </button>
      </main>
    )
  }

  if (event.data == null) {
    return (
      <main
        className={`with-tabbar min-h-dvh bg-app pt-[max(calc(var(--ds-safe-top)+32px),12px)] ${GUTTER}`}
      >
        <p className="display text-d-sm [text-wrap:balance]">{t('event.gone.title')}</p>
        <p className="mt-6 text-fg-muted [text-wrap:pretty]">{t('event.gone.body')}</p>
        <Link
          to="/"
          onClick={goBack}
          className="-ml-2 mt-8 inline-flex min-h-[44px] items-center px-2 text-md font-bold text-brand-label"
        >
          {t('event.gone.back')}
        </Link>
      </main>
    )
  }

  const e = event.data
  const summary = summaryOf(summaries.data ?? [], id)
  const { going, faces, mine } = summary
  const left = placesLeft(e, going)
  const starts = new Date(e.starts_at)
  // Començada i acabada no són el mateix. Fins ara tot penjava de
  // `starts_at < ara`, i una casa rural de divendres a diumenge deia «Ja ha
  // passat» a tothom que encara hi era dins. El que es fa ABANS —dir que hi
  // vas, compartir-la, desar-la al calendari— es tanca en començar; el que
  // DESCRIU la nit —el xip, el temps del verb, «hi vam ser»— espera que acabi.
  const phase = eventPhase(e.starts_at, e.ends_at, now.getTime())
  const started = phase !== 'upcoming'
  const ended = phase === 'over'
  // El títol no arriba fins a la revelació, i és el que decideix mitja
  // pantalla: sense títol no hi ha places, ni cotxes, ni sí/potser/no, perquè
  // ningú no sap a què diria que sí.
  const hidden = titleIsHidden(e.titulo)
  // Una reunió no és una festa amb menys camps: no té portada, ni places, ni
  // preu, ni cotxes, i el que demana és «hi pots ser?» i no «hi véns?». Mitja
  // pantalla canvia, i el que la decideix és `tipo`.
  const isMeeting = e.tipo === 'reunio'
  const price = formatPrice(e.precio_cents, INTL_LOCALE[locale])
  const unknown = answers.unavailable
  // Only worth a tap once the door has let somebody in. Before that the
  // screen has nothing on it, and a link to nothing is a dead end.
  const inside = summary.attended
  const cover = covers.data?.get(coverPath ?? '') ?? null
  const hasCover = coverPath !== null
  const answerFirst = e.published && !isMeeting && !hidden && !started
  const checkinFirst = locationHash === '#soc-aqui'
  // Mentre la festa passa, la pregunta deixa de ser «hi véns?». I un cop
  // fitxat el bloc es queda: acaba de dir-te que hi ets i t'ofereix la foto, i
  // desmuntar-lo perquè `mine` ha canviat seria treure-ho de la pantalla en el
  // mateix moment que hi apareix.
  const answerSlot: 'meeting' | 'event' | null = isMeeting
    ? e.tancada_at === null
      ? 'meeting'
      : null
    : hidden || started || mine === 'asistio' || justCheckedIn
      ? null
      : 'event'
  const canCheckIn =
    !hidden &&
    (justCheckedIn ||
      (!closed &&
        mine !== 'asistio' &&
        isOpen(checkinWindow(e.starts_at, e.ends_at), now.getTime())))

  // Obrir la finestra de fitxatge manté oberta la pregunta fins a l'inici.
  // L'àncora de l'Inici prioritza el fitxatge quan el soci arriba a la porta.
  const checkinSlot = canCheckIn ? (
    <CheckinBlock
      event={e}
      onDone={() => {
        setJustCheckedIn(true)
      }}
    />
  ) : null
  const placesSlot =
    hidden || isMeeting ? null : (
      <Places
        closed={closed || unknown || answers.loading}
        total={e.plazas}
        puntos={e.puntos}
        left={left}
        going={going}
        phase={phase}
        waiting={waitlist.data?.total ?? 0}
      />
    )
  const rosterSlot =
    hidden || isMeeting || closed || unknown || going === 0 ? null : (
      <section className={`pt-9 ${GUTTER}`}>
        <div className="flex items-center gap-4">
          <div className="flex items-center">
            {faces.slice(0, FACES).map((face, index) => (
              <span
                key={face.user_id}
                className="relative rounded-full border-2 border-app [box-sizing:content-box]"
                style={{ marginLeft: index === 0 ? 0 : -11, zIndex: FACES - index }}
              >
                <Avatar src={face.avatar_url} size={34} />
              </span>
            ))}
          </div>
          <p className="text-md font-bold text-fg-secondary [text-wrap:pretty]">
            {ended ? t('event.whoCame', { count: going }) : t('event.whoComes', { count: going })}
          </p>
        </div>
        <p className="mt-4 text-sm text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
          {t('event.onlyYeses')}
        </p>
        {summary.recent_total > 0 ? (
          <p className="mt-6 flex items-center gap-[9px] text-md-lo text-fg-muted">
            <span aria-hidden="true" className="size-[9px] flex-none rounded-full bg-brand" />
            <span className="flex-1 [text-wrap:pretty]">
              {t('event.movement', { count: summary.recent_total })}
            </span>
          </p>
        ) : null}
      </section>
    )
  const responseSlot =
    answerSlot === null ? null : closed ? (
      <section className={GUTTER}>
        <PendingNote className="pt-9" />
      </section>
    ) : unknown ? (
      <AnswersUnknown onRetry={answers.retry} />
    ) : answers.loading ? (
      <AnswerSkeleton />
    ) : answerSlot === 'meeting' ? (
      <MeetingAnswer
        event={e}
        mine={mine}
        pending={answer.isPending}
        onAnswer={(a) => {
          // El recompte «2 de 3 hi seran» surt de `meeting_roster`, que té
          // la seva pròpia clau: `useAnswer` només toca les
          // assistències, o sigui que sense això la xifra es
          // queda com estava i sembla que la resposta no s'hagi desat.
          // Al `onSuccess` de la crida i no al costat del `mutate`, perquè
          // `mutate` no espera i el refetch sortiria abans de l'escriptura.
          answer.mutate(
            { eventId: e.id, estado: a },
            {
              onSuccess: () => {
                void client.invalidateQueries({ queryKey: meetingKeys.roster(e.id) })
              },
            },
          )
        }}
      />
    ) : (
      <AnswerBlock
        mine={mine}
        confirm={e.cal_confirmacio}
        left={left}
        position={
          waitlist.data?.posicio == null ? null : formatOrdinal(waitlist.data.posicio, locale)
        }
        pending={answer.isPending}
        answer={answer}
        onAnswer={(a) => {
          answer.mutate({
            eventId: e.id,
            estado: a,
            optimistic: false,
          })
        }}
        when={formatDateLong(starts, locale)}
        where={e.ubicacion}
        offer={e}
      />
    )

  return (
    <main className="with-tabbar min-h-dvh bg-app">
      {/* Una reunió no té portada, i per tant tampoc el camí de tornada que
          hi va a dins: se'n queda amb el capçal que fa servir tota la resta de
          l'app quan no hi ha barra de pestanyes. */}
      {isMeeting ? (
        <JuntaHeader
          to="/"
          viaHistory
          label={t('nav.home')}
          aside={
            <span className="eyebrow-sm flex-none rounded-xs border border-surface-8 px-4 py-3 text-fg-muted">
              {t(e.abast === 'junta' ? 'meeting.chipScope' : 'meeting.chip')}
            </span>
          }
        />
      ) : (
        <Cover
          coverUrl={cover}
          hasCover={hasCover}
          phase={phase}
          corner={
            <Link
              to="/"
              onClick={goBack}
              aria-label={t('actions.back')}
              className="grid size-[44px] place-items-center rounded-full bg-[oklch(0.15_0.012_25/0.7)] text-2xl text-fg backdrop-blur-[6px]"
            >
              <span aria-hidden="true">←</span>
            </Link>
          }
        />
      )}

      <EventHeading
        title={eventTitle(e.titulo)}
        hasCover={hasCover}
        plain={hidden || isMeeting}
        headingRef={revealHeading}
      >
        {hidden ? <HiddenChip /> : started ? null : <Share event={e} />}
      </EventHeading>
      <section className={GUTTER}>
        {hidden ? (
          <p className="mt-6 text-lg leading-[1.4] text-fg-secondary [text-wrap:pretty]">
            {t('event.teaser.lead', { when: formatDateLong(starts, locale) })}
          </p>
        ) : !answerFirst && e.teaser !== null ? (
          <p className="mt-6 text-lg text-fg-secondary [text-wrap:pretty]">{e.teaser}</p>
        ) : null}
      </section>

      {checkinFirst ? checkinSlot : null}

      {/* El compte enrere gran, al lloc on hi hauria les cares de qui hi va:
          encara no hi va ningú, perquè encara no es pot dir a què. */}
      {hidden && e.reveal_at !== null ? (
        <div className={GUTTER}>
          <BigCountdown revealAt={e.reveal_at} />
          <p className="mt-7 text-sm font-bold text-fg-muted">
            {t('event.teaser.opensAt', { when: formatDateTime(new Date(e.reveal_at), locale) })}
          </p>
        </div>
      ) : null}

      {isMeeting && !closed ? <MeetingRoster event={e} /> : null}

      {answerFirst ? null : rosterSlot}

      {/* The three facts people ask in the group, in the order they ask them.
          Amb el títol amagat es queden totes tres amb «Encara no» al lloc del
          valor, i no desapareixen: una pantalla sense la fila del lloc fa
          pensar que l'esdeveniment no en té, i el que passa és que encara no
          es pot dir. */}
      <section className={`border-b border-surface-7 py-6 ${GUTTER}`}>
        <Fact
          label={t('event.facts.when')}
          value={whenText(starts, e.ends_at === null ? null : new Date(e.ends_at), locale, t)}
        />
        {hidden ? (
          <Fact label={t('event.facts.where')} value={t('event.teaser.notYet')} unknown />
        ) : e.ubicacion === null ? null : (
          <Fact label={t('event.facts.where')} value={e.ubicacion} />
        )}
        {/* Una reunió no té preu; té punts, que és el que la gent ve a
            saber. I una de junta no en dóna cap, i ho diu: un zero sense
            explicació sembla un error. */}
        {isMeeting ? (
          <Fact
            label={t('junta.form.points')}
            value={e.puntos > 0 ? t('meeting.points', { punts: e.puntos }) : t('meeting.noPoints')}
          />
        ) : (
          <Fact
            label={t('event.facts.price')}
            value={hidden ? t('event.teaser.notYet') : (price ?? t('event.facts.free'))}
            unknown={hidden}
          />
        )}
      </section>

      {answerFirst ? (
        <>
          {placesSlot}
          {responseSlot}
          {e.teaser === null ? null : (
            <p className={`pt-8 text-lg text-fg-secondary [text-wrap:pretty] ${GUTTER}`}>
              {e.teaser}
            </p>
          )}
          {rosterSlot}
        </>
      ) : null}

      {/* Desar al calendari té sentit abans de l'inici i amb el títol revelat. */}
      {started || hidden ? null : <CalendarRow event={e} />}

      {isMeeting ? <MeetingActa event={e} /> : null}

      {/* Places, cotxes, gimcana i el sí/potser/no no hi són: no se sap ni què
          és. L'única cosa que es pot fer és dir «avisa'm». */}
      {hidden ? (
        <section className={GUTTER}>
          {closed ? <PendingNote className="pt-9" /> : <InterestBlock eventId={e.id} />}
        </section>
      ) : null}

      {answerFirst ? null : placesSlot}

      {hidden || inside === 0 ? null : (
        <section className={`pt-12 ${GUTTER}`}>
          <Link
            to={`/esdeveniment/${id}/dins`}
            className="flex min-h-[64px] items-center justify-between gap-6 border border-surface-8 bg-surface-2 px-7 py-6 text-fg"
          >
            <span className="flex items-center gap-5">
              {ended ? null : (
                <span
                  aria-hidden="true"
                  className="size-[10px] flex-none rounded-full bg-success"
                />
              )}
              <span className="text-md font-bold [text-wrap:balance]">
                {t(ended ? 'inside.linkPast' : 'inside.link')}
              </span>
            </span>
            <span className="tabular flex-none text-2xl font-bold">{inside}</span>
          </Link>
        </section>
      )}

      {checkinFirst ? null : checkinSlot}

      {answerFirst ? null : responseSlot}

      {hidden || isMeeting ? null : <ViatgerBlock eventId={e.id} />}

      {/* Right after fitxar, which is the moment somebody wants to say so.
          Only for whoever the door actually let in. */}
      {!hidden && mine === 'asistio' && !ended ? (
        <section className={`pt-12 ${GUTTER}`}>
          <CheckinShare event={e} cover={cover} going={going} />
        </section>
      ) : null}

      {/* Only once it is over, and then for ever: the card on the Inici is the
          nudge and this is where somebody comes looking a fortnight later. */}
      {/* La gimcana surt sola mentre la festa passa i desapareix quan acaba:
          la mateixa finestra que la de fitxar, i cap interruptor. */}
      {/* Només per a qui ja és dins: la gimcana, la nit, la galeria i la targeta
          de resum es llegeixen o s'escriuen amb una RPC o una política que
          demana estar aprovat, i les dues últimes porten un recompte. */}
      {hidden || isMeeting || closed ? null : (
        <>
          <GimcanaLink eventId={e.id} />

          {ended ? <MyNightBlock eventId={e.id} /> : null}

          {/* La galeria és d'una nit que ja ha passat: mentre la festa dura, la
            gent hi és. Va després del díptic perquè allò és teu i això és de
            tothom. */}
          {ended ? <GalleryBlock eventId={e.id} /> : null}

          {ended ? (
            <section className={`pt-12 ${GUTTER}`}>
              <ShareCard
                variant="quiet"
                card={async (): Promise<Card> => ({
                  kind: 'recap',
                  photo: await loadCardImage(cover),
                  eyebrow: `${formatDayMonth(starts, locale)} · ${t('share.recap')}`,
                  headline: eventTitle(e.titulo),
                  stats: [
                    { value: String(going), label: t('share.wereThere') },
                    ...(e.puntos > 0
                      ? [{ value: `+${String(e.puntos)}`, label: t('share.pointsFor') }]
                      : []),
                  ],
                  footnote: null,
                })}
                name={[eventTitle(e.titulo), 'recap']}
              />
            </section>
          ) : null}
        </>
      )}

      {hidden || e.transport_info === null ? null : (
        <section className={`pt-12 ${GUTTER}`}>
          <h2 className="eyebrow text-fg-muted">{t('event.transport')}</h2>
          <p className="mt-6 text-base text-fg-secondary [text-wrap:pretty]">{e.transport_info}</p>
        </section>
      )}

      {/* Only where somebody has to drive. The flag is per event and not per
          type: a party out of town needs cars, a casa rural fifteen minutes
          away does not. */}
      {/* I els cotxes tampoc: encara no se sap on és, o sigui que no hi ha cap
          trajecte a oferir. */}
      {e.te_cotxes && !hidden && !isMeeting && !closed ? <RidesBlock eventId={e.id} /> : null}

      {hidden || e.descripcion === null ? null : (
        <section className={`pt-6 pb-8 ${GUTTER}`}>
          <p className="text-base text-fg-secondary [text-wrap:pretty]">{e.descripcion}</p>
        </section>
      )}
    </main>
  )
}

/**
 * "Ja sóc dins", with the photograph the scanner took.
 *
 * Its own component so the nights query only runs on an event somebody is
 * actually checked in to, rather than on every event page for the sake of a
 * button that is usually not there.
 */
function CheckinShare({
  event,
  cover,
  going,
}: {
  readonly event: EventRow
  readonly cover: string | null
  readonly going: number
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.language)

  const nights = useQuery({ queryKey: photoKeys.nights(), queryFn: fetchNights })
  const night = nights.data?.find((n) => n.event_id === event.id)
  const entry = night?.entry_photo_url ?? null

  const urls = useSignedUrls(DOOR_PHOTOS, entry === null ? [] : [entry])

  const at = night?.checked_in_at == null ? null : new Date(night.checked_in_at)
  const starts = new Date(event.starts_at)

  return (
    <ShareCard
      card={async (): Promise<Card> => ({
        kind: 'checkin',
        // Your own door photograph if there is one, and the poster if not:
        // both are pictures of that night, and one of them always exists.
        photo: await loadCardImage(entry === null ? cover : (urls.data?.get(entry) ?? cover)),
        // The day and the time you walked in, not the day and the time it
        // started: `formatDateLong` already ends in "a les 22:00", so using it
        // here printed two different times next to each other.
        when:
          at === null
            ? `${formatWeekdayLong(starts, locale)} ${formatDayMonth(starts, locale)}`
            : `${formatWeekdayLong(starts, locale)} ${formatDayMonth(starts, locale)} · ${formatTime(at, locale)}`,
        headline: t('share.checkin'),
        what:
          event.ubicacion === null
            ? eventTitle(event.titulo)
            : `${eventTitle(event.titulo)} · ${event.ubicacion}`,
        count:
          event.plazas === null ? null : t('share.weAre', { dins: going, total: event.plazas }),
      })}
      name={[eventTitle(event.titulo), 'dins']}
    />
  )
}

/**
 * Passing an event on to somebody.
 *
 * The way an event actually spreads is one person sending a link into a group
 * chat, and until now the only way to do that was to copy the address bar,
 * which nobody does from an installed app because there is no address bar.
 *
 * `navigator.share` where it exists — on an installed iPhone it opens the
 * system sheet with WhatsApp first, which is where this is going anyway — and
 * the clipboard where it does not. The label is the confirmation, the same as
 * the invitation code's copy button, because a toast on a screen somebody is
 * about to leave is a toast nobody reads.
 */
function Share({ event }: { readonly event: EventRow }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)

  const link = `${window.location.origin}/esdeveniment/${event.id}`

  async function send(): Promise<void> {
    const text = t('event.shareText', { title: eventTitle(event.titulo), link })
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ text })
        return
      }
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => {
        setCopied(false)
      }, 2500)
    } catch {
      // The share sheet was dismissed, or the clipboard was refused. Neither
      // is a failure worth a message: nothing was lost and the person is
      // looking at the thing they wanted to send.
      setCopied(false)
    }
  }

  return (
    <button
      type="button"
      onClick={() => void send()}
      className="-mr-2 min-h-[44px] px-2 text-sm font-bold underline"
    >
      {copied ? t('event.shared') : t('actions.share')}
    </button>
  )
}

/**
 * El lloc de la resposta quan el resum no ha arribat.
 *
 * Els botons hi serien com si no hagués contestat, i un «sí» premut aquí podria
 * trepitjar una llista d'espera o una sol·licitud que no es veu. La mateixa
 * línia que l'Inici, amb el seu «torna-ho a provar».
 */
function AnswersUnknown({ onRetry }: { readonly onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <section className={`pt-12 pb-8 ${GUTTER}`}>
      <div
        role="status"
        className="flex min-h-[56px] items-center justify-between gap-3 rounded-cta border-[1.5px] border-surface-9 bg-surface-2 px-[18px] py-[10px]"
      >
        <p className="text-md-lo font-bold text-fg-secondary [text-wrap:pretty]">
          {t('home.cta.unknown')}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="-mr-3 min-h-[44px] flex-none px-3 text-sm font-bold text-brand-label"
        >
          {t('actions.retry')}
        </button>
      </div>
    </section>
  )
}

/**
 * La silueta de la pantalla, no una paraula al mig.
 *
 * Aquesta era la pitjor de les cinc: tota la pàgina es reduïa a «Un segon…»
 * centrat verticalment, així que amb cobertura dolenta l'esdeveniment que
 * algú acaba de tocar des de l'Inici no ensenyava res del que ja se sabia
 * —que hi ha una foto, un títol i tres botons.
 */
function EventSkeleton() {
  return (
    <Skeleton className="with-tabbar min-h-dvh bg-app">
      <div className={`pt-[max(calc(var(--ds-safe-top)+4px),12px)] ${GUTTER}`}>
        <SkeletonBar w="w-[44px]" h="h-[44px]" className="rounded-full" />
      </div>
      <div className={`pt-8 ${GUTTER}`}>
        <SkeletonBar w="w-[85%]" h="h-[32px]" />
      </div>
      <div className={`mt-9 space-y-4 border-y border-surface-7 py-8 ${GUTTER}`}>
        <SkeletonBar w="w-[76%]" h="h-[18px]" />
        <SkeletonBar w="w-[58%]" h="h-[18px]" />
        <SkeletonBar w="w-[38%]" h="h-[18px]" />
      </div>
      <AnswerSkeleton />
    </Skeleton>
  )
}

function AnswerSkeleton() {
  return (
    <Skeleton className={`pt-9 ${GUTTER}`}>
      <SkeletonBar w="w-[78%]" h="h-[20px]" />
      <div className="mt-6">
        <ButtonGroup>
          {ANSWERS.map((a) => (
            <SkeletonBar key={a} w="w-full" h="h-[56px]" />
          ))}
        </ButtonGroup>
      </div>
    </Skeleton>
  )
}

function AnswerBlock({
  mine,
  confirm,
  left,
  position,
  pending,
  answer,
  onAnswer,
  when,
  where,
  offer,
}: {
  readonly mine: AttendanceState | null
  /** Whether a yes on this event is a request the junta has to decide. */
  readonly confirm: boolean
  readonly left: number | null
  readonly position: string | null
  readonly pending: boolean
  /** L'estat de la crida, per dir què passa quan la resposta no arriba. */
  readonly answer: ComponentProps<typeof AnswerNote>['answer']
  readonly onAnswer: (a: Answer) => void
  /** Weekday, date and start time in one — formatDateLong already joins them. */
  readonly when: string
  readonly where: string | null
  /**
   * L'esdeveniment, només per a la proposta del calendari.
   *
   * Entra sencer i no per camps solts perquè el fitxer en vol sis —títol,
   * inici, final, lloc, descripció i id— i passar-los un per un seria sis
   * paràmetres més en una signatura que ja en té nou. `null` quan no hi ha
   * res a proposar.
   */
  readonly offer: EventRow | null
}) {
  const { t } = useTranslation()
  const confirmed = mine === 'si'
  const full = left === 0
  const waiting = mine === 'espera'
  // Asked and undecided, and turned down. Both are separate from a plain yes
  // and from a plain no, and saying either of those instead would be the app
  // telling somebody something that is not true about their own trip.
  const requested = mine === 'sollicitat'
  const refused = mine === 'rebutjat'

  return (
    <section className={`pt-6 pb-8 ${GUTTER}`}>
      <h2 className="text-lg font-bold [text-wrap:pretty]">
        {t(
          confirmed || waiting || requested
            ? 'event.ask.yourAnswer'
            : confirm
              ? 'event.ask.confirmTitle'
              : full
                ? 'event.ask.full'
                : 'event.ask.title',
        )}
      </h2>

      {/* Answering back. A lit button is a weak confirmation on a phone — you
          tap, a colour changes, and you are not sure it saved — and this is
          also where the two things you need on the way there get repeated. */}
      {waiting || mine === null ? null : (
        <Notice as="div" tone="neutral" className="mt-6">
          <p className="text-base font-bold [text-wrap:pretty]">
            {requested
              ? t('event.said.requested')
              : refused
                ? t('event.said.refused')
                : mine === 'si'
                  ? where === null
                    ? t('event.said.yesNoPlace', { when })
                    : t('event.said.yes', { when, where })
                  : mine === 'potser'
                    ? t('event.said.maybe')
                    : mine === 'no'
                      ? t('event.said.no')
                      : t('event.said.nothing')}
          </p>
          <p className="mt-3 text-sm text-fg-muted [text-wrap:pretty]">
            {requested
              ? t('event.said.requestedSub')
              : refused
                ? t('event.said.refusedSub')
                : mine === 'si'
                  ? t('event.said.yesSub')
                  : mine === 'potser'
                    ? t('event.said.maybeSub')
                    : mine === 'no'
                      ? t('event.said.noSub')
                      : t('event.said.nothingSub')}
          </p>
        </Notice>
      )}

      {/* Next to the button that causes it, not in a footnote at the bottom.
          On a full event the yes button joins a queue instead, and a queue is
          not a public list — saying it is would be a warning about something
          that does not happen. */}
      <p className="mt-6 text-sm text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
        {waiting
          ? t('event.ask.queuePrivate')
          : requested
            ? t('event.ask.requestedPrivate')
            : confirm && mine !== 'si'
              ? t('event.ask.requestWarning')
              : mine === 'si'
                ? t('event.ask.yesPublic')
                : mine === 'potser' || mine === 'no'
                  ? t('event.ask.privateAnswer')
                  : full
                    ? t('event.ask.queueWarning')
                    : t('event.ask.yesWarning')}
      </p>

      <div className="mt-6" aria-busy={pending}>
        <ButtonGroup>
          {ANSWERS.map((a) => {
            // A request lights the yes button: it is what was asked for, and
            // a refusal does not, because nothing is selected any more.
            const selected = mine === a || (a === 'si' && (waiting || requested))
            // Abans de contestar, els tres botons eren tres contorns idèntics:
            // cap jerarquia en els dos segons que dura la decisió. El «sí» és
            // l'acció que omple la sala i la que l'Inici ja tracta com a
            // primària, així que aquí també es pinta com a tal.
            //
            // Pintat, no premut: `aria-pressed` segueix la resposta de debò, que
            // encara no existeix. Dir a un lector de pantalla que el «sí» està
            // seleccionat quan no ho està seria mentir-li sobre l'única cosa que
            // aquesta pantalla li ha de dir.
            const lit = selected || (a === 'si' && mine === null)
            return (
              <Button
                key={a}
                disabled={pending}
                aria-pressed={selected}
                aria-disabled={selected || undefined}
                variant={lit ? 'primary' : 'secondary'}
                onClick={() => {
                  if (!selected) onAnswer(a)
                }}
                className="min-w-0 px-4! text-lg!"
              >
                {a !== 'si'
                  ? t(`actions.${a === 'potser' ? 'maybe' : 'no'}`)
                  : confirmed
                    ? t('actions.yes')
                    : requested || (confirm && !waiting)
                      ? t('event.ask.request')
                      : waiting || full
                        ? t('event.ask.queue')
                        : t('actions.yes')}
              </Button>
            )
          })}
        </ButtonGroup>
      </div>

      <StreakLine />
      <AnswerNote answer={answer} className="mt-6" />

      {mine === 'si' && offer !== null ? <CalendarOffer event={offer} /> : null}

      {waiting ? (
        <Notice className="mt-8">
          {position === null ? t('event.queue.onList') : t('event.queue.position', { position })}
        </Notice>
      ) : null}
    </section>
  )
}
