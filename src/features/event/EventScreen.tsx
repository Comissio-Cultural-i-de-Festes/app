import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { type ComponentProps, type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams } from 'react-router'

import { fetchSummaries, homeKeys, placesLeft } from '@/features/home/api'
import { dayStartIso, summaryOf } from '@/features/home/summary'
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
import { useNow } from '@/lib/useNow'
import type { EventRow } from '@/lib/schema'
import { Button } from '@/ui/Button/Button'
import { Titol } from '@/ui/Cartell/Titol'
import { tintaDe } from '@/ui/Cartell/tinta'
import { useCovers } from '@/ui/Cover/useCovers'
import { Nota } from '@/ui/Nota/Nota'
import { NavRow } from '@/ui/Row/Row'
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
import { diaDeCartell } from './cartell'
import { CartellFitxa } from './CartellFitxa'
import { Resposta } from './Resposta'
import { Tapat } from './Tapat'
import { Fact, Fets, FetsDe, Qui, Torna } from './detail'
import { JuntaHeader } from '@/features/junta/JuntaHeader'
import { DOOR_PHOTOS } from '@/lib/storage'
import { useSignedUrls } from '@/lib/useSignedUrls'
import { useBack } from '@/lib/useBack'

import { CalendarRow } from './Calendar'
import { MeetingActa, MeetingRoster } from './Meeting'
import { facesNames, useFaceNames } from './names'
import { trossos } from './enllacos'
import { eventPhase } from './phase'
import { ViatgerBlock } from './ViatgerBlock'
import { BigCountdown, InterestBlock } from './Teaser'
import { useShareEvent } from './useShareEvent'
import { eventTitle, titleIsHidden } from './title'
import { faltaTornar } from './faltaTornar'
import { whenText } from './whenText'

const GUTTER = 'px-[var(--ds-gutter)]'

/**
 * Un pla, sencer: ets a dins del cartell.
 *
 * La mateixa tinta que a la paret pinta el tros de dalt de la pantalla —qui hi va,
 * on, quant i què— i les tires pengen a baix, sempre a la vista. El que ve després
 * ja no és el cartell sinó el que hi pots fer: el calendari, els cotxes, les dades
 * de viatger. Va sobre la paret.
 *
 * TRES PANTALLES EN UNA, i el que les separa és el temps. Abans, tinta i tires.
 * Mentre passa, una sola tira: ja hi ets? I després, la foto a tot color i el que
 * en queda. Una reunió no té cartell, i un pla tapat és el cartell amb el full.
 */
export function EventScreen() {
  const { id = '' } = useParams()
  // D'un pla a un altre es comença de nou: el que s'ha fitxat aquí no val allà.
  return <Fitxa key={id} id={id} />
}

function Fitxa({ id }: { readonly id: string }) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  // Qui encara és pendent no llegeix les assistències dels altres ni pot
  // contestar: tot el que en depèn queda fora de la pantalla en lloc de
  // pintar-se a zero o de fallar en prémer-ho.
  const { closed } = useAccess()
  const { hash: locationHash } = useLocation()
  const { onClick: goBack } = useBack()

  // Una sola lectura del rellotge per a tota la pantalla. Cridar
  // Date.now() dos cops durant un render pot posar «ja ha passat» i «s'ha
  // apuntat avui» a bandes diferents de la mateixa mitjanit.
  const now = new Date(useNow())
  const [justCheckedIn, setJustCheckedIn] = useState(false)

  const event = useQuery({ queryKey: eventKeys.one(id), queryFn: () => fetchEvent(id) })

  // Si s'ha vist tapat en aquesta visita i ara ja té títol, és el moment: el full
  // cau. Obrir un pla que ja es podia dir és navegar i prou.
  const [tapat, setTapat] = useState<string | null>(null)
  if (event.data != null && titleIsHidden(event.data.titulo) && tapat !== id) setTapat(id)

  const view = useAvailability(event)
  // El resum i no les files: aquí es pinten cinc cares, uns recomptes i la
  // meva resposta, i la llista sencera de qui és dins té la seva pantalla.
  const desde = dayStartIso(now)
  const summaries = useQuery({
    queryKey: homeKeys.summaries([id], desde),
    queryFn: () => fetchSummaries([id], desde),
    // `desde` canvia a mitjanit, i les tires no han de marxar a mitja festa.
    placeholderData: keepPreviousData,
  })
  // Si el resum no arriba, no se sap quanta gent hi va ni què vaig dir: les
  // places serien les de l'esdeveniment sencer i les tires, les d'algú que no
  // ha contestat. Es pinta el que no en depèn, com a la paret.
  const answers = useAvailability(summaries)
  const waitlist = useQuery({
    queryKey: eventKeys.waitlist(id),
    queryFn: () => fetchWaitlist(id),
  })
  const names = useFaceNames(summaryOf(summaries.data ?? [], id).faces)
  const coverPath = titleIsHidden(event.data?.titulo) ? null : (event.data?.cover_url ?? null)
  const covers = useCovers([coverPath])

  // L'Inici hi envia amb `#soc-aqui` quan la finestra és oberta: un toc i cap
  // scroll, que és el que demana algú a la porta amb una mà lliure. L'àncora
  // no existeix fins que hi ha dades, i el bloc de fitxatge depèn també de la
  // meva resposta, així que espera les dues consultes en lloc del muntatge.
  useEffect(() => {
    if (locationHash !== '#soc-aqui') return
    document.getElementById('soc-aqui')?.scrollIntoView({ block: 'center' })
  }, [locationHash, event.isSuccess, summaries.isSuccess])

  if (view.loading) return <EventSkeleton />

  // Sense xarxa la consulta es posa en pausa i no falla: amb `isError` aquí,
  // obrir un enllaç a un esdeveniment sota terra era l'esquelet per sempre.
  if (view.unavailable) {
    return (
      <Buida
        id={id}
        alerta
        titol={t(view.messageKey)}
        accio={
          <Button variant="secondary" onClick={view.retry}>
            {t('actions.retry')}
          </Button>
        }
      />
    )
  }

  if (event.data == null) {
    return (
      <Buida
        id={id}
        titol={t('event.gone.title')}
        accio={
          <Link
            to="/"
            onClick={goBack}
            className="inline-flex min-h-[44px] items-center text-lg font-bold text-fg underline decoration-2 underline-offset-4"
          >
            {t('event.gone.back')}
          </Link>
        }
      >
        {t('event.gone.body')}
      </Buida>
    )
  }

  const e = event.data
  const summary = summaryOf(summaries.data ?? [], id)
  const { going, faces, mine, attended } = summary
  const noms = facesNames(faces, names.data)
  // Començada i acabada no són el mateix. El que es fa ABANS —dir que hi vas,
  // compartir-la, desar-la al calendari— es tanca en començar; el que DESCRIU la
  // nit —el temps del verb, la foto en color— espera que acabi.
  const phase = eventPhase(e.starts_at, e.ends_at, now.getTime())
  const started = phase !== 'upcoming'
  const ended = phase === 'over'
  const hidden = titleIsHidden(e.titulo)
  const isMeeting = e.tipo === 'reunio'
  const known = !closed && !answers.unavailable && !answers.loading
  const left = known ? placesLeft(e, going) : null
  const cover = covers.data?.get(coverPath ?? '') ?? null

  // Mentre la festa passa, la pregunta deixa de ser «hi vens?». I un cop fitxat
  // tampoc es torna a fer. Una reunió es pot contestar fins que la junta la tanca.
  const asks = isMeeting
    ? e.tancada_at === null
    : e.published && !hidden && !started && mine !== 'asistio' && !justCheckedIn
  const strips = asks && !closed
  const canCheckIn =
    !hidden &&
    !isMeeting &&
    (justCheckedIn ||
      (!closed &&
        mine !== 'asistio' &&
        isOpen(checkinWindow(e.starts_at, e.ends_at), now.getTime())))

  const qui =
    known && !hidden && !isMeeting ? (
      <Qui
        phase={phase}
        faces={faces}
        noms={phase === 'upcoming' ? noms : []}
        // Passada la festa compten els que hi van ser, com a la paret.
        going={phase === 'over' || (phase === 'live' && attended > 0) ? attended : going}
        left={left}
        total={e.plazas}
        waiting={waitlist.data?.total ?? null}
        mine={mine}
        davant={waitlist.data?.posicio == null ? null : waitlist.data.posicio - 1}
      />
    ) : null

  const checkin = canCheckIn ? (
    <CheckinBlock
      event={e}
      onDone={() => {
        // El bloc es queda: acaba de dir-te que hi ets i t'ofereix la foto, i
        // desmuntar-lo perquè `mine` ha canviat seria treure-ho de la pantalla en
        // el mateix moment que hi apareix.
        setJustCheckedIn(true)
      }}
    />
  ) : null

  // Si ja es pot fitxar, al peu hi va «Soc aquí» i la resposta segueix al seu lloc.
  const peu = strips ? (
    <div className={checkin === null ? 'peu-tires' : ''}>
      <Resposta
        event={e}
        summary={summary}
        left={left}
        answers={answers.loading ? 'waiting' : answers.unavailable ? 'unavailable' : 'known'}
        position={
          waitlist.data?.posicio == null ? null : formatOrdinal(waitlist.data.posicio, locale)
        }
        onRetry={answers.retry}
      />
    </div>
  ) : null

  return (
    <main
      data-fitxa={id}
      className={`min-h-dvh bg-app ${strips || checkin !== null ? 'amb-tires' : 'with-tabbar'}`}
    >
      {isMeeting ? (
        <Reunio event={e} closed={closed} peu={peu} />
      ) : hidden ? (
        <div
          data-tinta="negre"
          className="contents [--torna-lletra:oklch(0.984_0.015_81)] [--torna:oklch(0.2_0.012_36)]"
        >
          <Torna />
          <Tapat event={e} as="h1" className="cartell-fitxa" />
        </div>
      ) : ended ? (
        <Viscut event={e} cover={cover} ambFoto={coverPath !== null} qui={qui} />
      ) : (
        <article data-tinta={tintaDe(e.tipo)} className="bg-[var(--paper)] text-[var(--text)]">
          <Torna />
          <CartellFitxa
            as="h1"
            event={e}
            foto={cover}
            mine={mine}
            left={left}
            now={now.getTime()}
            destapa={tapat === id}
          />
          <div className={`flex flex-col gap-9 pt-7 pb-12 [--vora:var(--paper)] ${GUTTER}`}>
            {qui}
            <FetsDe event={e} />
            {started && mine === 'si' ? null : <Estat mine={mine} />}
            {/* Al peu de la pantalla (`fixed`) sigui on sigui: això és l'ordre amb què
                es llegeix i es recorre. A la porta, primer «ja hi ets?». */}
            {checkin === null ? peu : null}
            {e.teaser === null || e.teaser.trim() === '' ? null : (
              <p className="text-2xl leading-[1.3] font-semibold [overflow-wrap:anywhere] [text-wrap:pretty]">
                {e.teaser}
              </p>
            )}
            {e.descripcion === null ? null : <Text>{e.descripcion}</Text>}
            {e.transport_info === null ? null : (
              <div>
                <h2 className="display text-d-xs">{t('event.transport')}</h2>
                <Text className="mt-3">{e.transport_info}</Text>
              </div>
            )}
            {started ? null : <Envia event={e} />}
          </div>
        </article>
      )}

      {/* La finestra de fitxar és d'unes hores: mentre és oberta, el primer que hi
          ha sota el cartell és això. */}
      {checkin}
      {checkin === null || isMeeting ? null : peu}

      {hidden ? (
        <section className={GUTTER}>
          <p className="pt-9 text-lg leading-[1.4] text-fg-secondary [text-wrap:pretty]">
            {t('event.teaser.lead', { when: formatDateLong(starts(e), locale) })}
          </p>
          {e.reveal_at === null ? null : (
            <>
              <BigCountdown revealAt={e.reveal_at} />
              <p className="mt-5 text-md font-semibold text-fg-muted">
                {t('event.teaser.opensAt', { when: formatDateTime(new Date(e.reveal_at), locale) })}
              </p>
            </>
          )}
          {/* L'única cosa que es pot fer amb un pla tapat és dir «avisa'm». */}
          {closed ? <PendingNote className="pt-9" /> : <InterestBlock eventId={e.id} />}
          <div className="pt-9 pb-8">
            <Fets>
              <Fact label={t('event.facts.where')} value={t('event.teaser.notYet')} unknown />
              <Fact label={t('event.facts.price')} value={t('event.teaser.notYet')} unknown />
            </Fets>
          </div>
        </section>
      ) : null}

      {/* Un pendent veu el cartell i no les tires: es diu per què, un sol cop. */}
      {asks && closed ? (
        <section className={GUTTER}>
          <PendingNote className="pt-9" />
        </section>
      ) : null}

      {/* Desar al calendari té sentit abans de l'inici i amb el títol revelat. */}
      {started || hidden ? null : <CalendarRow event={e} />}

      {hidden || isMeeting || attended === 0 || !known ? null : (
        <section className={`pt-9 ${GUTTER}`}>
          <NavRow
            to={`/esdeveniment/${id}/dins`}
            title={t(ended ? 'inside.linkPast' : 'inside.link')}
            sub={ended ? undefined : t('paret.already', { count: attended })}
          />
        </section>
      )}

      {hidden || isMeeting ? null : <ViatgerBlock eventId={e.id} />}

      {/* Just després de fitxar, que és el moment en què algú vol dir-ho.
          Només per a qui la porta sí que ha deixat entrar. */}
      {!hidden && mine === 'asistio' && !ended ? (
        <section className={`pt-9 ${GUTTER}`}>
          <CheckinShare event={e} cover={cover} going={going} />
        </section>
      ) : null}

      {/* Només per a qui ja és dins: la gimcana, la nit, la galeria i la targeta
          de resum es llegeixen o s'escriuen amb una RPC o una política que
          demana estar aprovat. */}
      {hidden || isMeeting || closed ? null : (
        <>
          <GimcanaLink eventId={e.id} />
          {/* El díptic és teu i la galeria és de tothom: primer el teu. */}
          {ended ? <MyNightBlock eventId={e.id} /> : null}
          {ended ? <GalleryBlock eventId={e.id} /> : null}
          {ended ? (
            <section className={`pt-9 pb-10 ${GUTTER}`}>
              <ShareCard
                variant="quiet"
                card={async (): Promise<Card> => ({
                  kind: 'recap',
                  photo: await loadCardImage(cover),
                  eyebrow: `${formatDayMonth(starts(e), locale)} · ${t('share.recap')}`,
                  headline: eventTitle(e.titulo),
                  stats: [
                    ...(attended > 0
                      ? [{ value: String(attended), label: t('share.wereThere') }]
                      : []),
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

      {/* Només on algú ha de conduir, i només quan ja se sap on anar. Encara hi és quan
          s'ha acabat, perquè falta la tornada. */}
      {e.te_cotxes && !hidden && !isMeeting && !closed && faltaTornar(e, now) ? (
        <RidesBlock eventId={e.id} />
      ) : null}
      <div className="h-12" />
    </main>
  )
}

const starts = (e: EventRow) => new Date(e.starts_at)

function Text({
  children,
  className = '',
}: {
  readonly children: string
  readonly className?: string
}) {
  return (
    <p
      className={`text-lg leading-[1.5] whitespace-pre-line [overflow-wrap:anywhere] [text-wrap:pretty] ${className}`}
    >
      {trossos(children).map(({ text, enllac }, i) =>
        enllac ? (
          <a
            key={i}
            href={text}
            target="_blank"
            rel="noopener noreferrer"
            className="text-current underline underline-offset-4"
          >
            {text}
          </a>
        ) : (
          text
        ),
      )}
    </p>
  )
}

/** El que cal saber de la teva resposta i no cap a la tira. */
function Estat({ mine }: { readonly mine: string | null }) {
  const { t } = useTranslation()
  if (mine === 'rebutjat') {
    return (
      <div className="border-t-2 border-current pt-5">
        <p className="text-lg font-bold">{t('event.said.refused')}</p>
        <Text className="mt-2">{t('event.said.refusedSub')}</Text>
      </div>
    )
  }
  const key =
    mine === 'si'
      ? 'event.said.yesSub'
      : mine === 'potser'
        ? 'event.said.maybeSub'
        : mine === 'sollicitat'
          ? 'event.said.requestedSub'
          : null
  return key === null ? null : (
    <p className="border-t-2 border-current pt-5 text-lg leading-[1.4] [text-wrap:pretty]">
      {t(key)}
    </p>
  )
}

function Envia({ event }: { readonly event: EventRow }) {
  const { t } = useTranslation()
  const { copied, uncopied, share } = useShareEvent(event)
  return (
    <>
      <button
        type="button"
        onClick={share}
        className="inline-flex min-h-[44px] items-center self-start text-lg font-bold underline decoration-2 underline-offset-4"
      >
        {copied ? t('event.shared') : t(event.tipo === 'reunio' ? 'actions.share' : 'event.send')}
      </button>
      {uncopied === null ? null : (
        <p role="alert" className="text-md [text-wrap:pretty]">
          {t('event.copyFailed')}{' '}
          <a href={uncopied} className="font-bold break-all text-inherit select-all">
            {uncopied}
          </a>
        </p>
      )}
    </>
  )
}

/**
 * Un pla que ja ha passat: la foto sencera i a tot color.
 *
 * Tot el que la paret ensenya del futur és a una tinta. Aquí la tinta marxa, que
 * és com es nota, sense cap rètol, que això ja ho has viscut.
 */
function Viscut({
  event,
  cover,
  ambFoto,
  qui,
}: {
  readonly event: EventRow
  readonly cover: string | null
  readonly ambFoto: boolean
  readonly qui: ReactNode
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  return (
    <div data-tinta="negre">
      <Torna />
      {ambFoto ? (
        <div className="h-[min(78vw,46svh,340px)] bg-surface-3">
          {cover === null ? null : (
            <img src={cover} alt="" className="size-full object-cover" decoding="async" />
          )}
        </div>
      ) : (
        <div className="h-[calc(var(--ds-safe-top-min)+58px)]" />
      )}
      <div className={`text-fg ${GUTTER}`}>
        <p className="display flex justify-between gap-6 border-b-[3px] border-current pt-7 pb-4 text-d-xs">
          <span>{diaDeCartell(starts(event), locale)}</span>
          <span>{t('event.past')}</span>
        </p>
        <Titol as="h1" text={eventTitle(event.titulo)} alt={0.6} className="mt-7" />
        <div className="mt-8 flex flex-col gap-6">
          {qui}
          <Fets>
            <Fact
              label={t('event.facts.when')}
              value={whenText(
                starts(event),
                event.ends_at === null ? null : new Date(event.ends_at),
                locale,
                t,
              )}
              frase
            />
            {event.ubicacion === null || event.ubicacion.trim() === '' ? null : (
              <Fact label={t('event.facts.where')} value={event.ubicacion} />
            )}
            <Fact
              label={t('event.facts.price')}
              value={formatPrice(event.precio_cents, INTL_LOCALE[locale]) ?? t('event.facts.free')}
            />
          </Fets>
          {event.puntos > 0 ? (
            <p className="text-lg font-semibold">{t('event.earned', { count: event.puntos })}</p>
          ) : null}
          {event.descripcion === null ? null : <Text>{event.descripcion}</Text>}
        </div>
      </div>
    </div>
  )
}

/** Una reunió: una nota, amb qui hi serà a dalt i l'ordre del dia a sota. */
function Reunio({
  event,
  closed,
  peu,
}: {
  readonly event: EventRow
  readonly closed: boolean
  readonly peu: ReactNode
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const ends = event.ends_at === null ? null : new Date(event.ends_at)
  return (
    <>
      <JuntaHeader
        to="/"
        viaHistory
        label={t('nav.home')}
        aside={
          <span className="flex-none text-md font-bold text-fg-muted">
            {t(event.abast === 'junta' ? 'meeting.chipScope' : 'meeting.chip')}
          </span>
        }
      />
      <div className={`pt-7 ${GUTTER}`}>
        <Titol as="h1" text={eventTitle(event.titulo)} alt={0.5} linies={3} />
        <div className="pt-8">
          <Fets>
            <Fact
              label={t('event.facts.when')}
              value={whenText(starts(event), ends, locale, t)}
              frase
            />
            {event.ubicacion === null ? null : (
              <Fact label={t('event.facts.where')} value={event.ubicacion} />
            )}
            {/* Una reunió no té preu; té punts, que és el que la gent ve a saber. I
                una de junta no en dóna cap, i ho diu: un zero sense explicació
                sembla un error. */}
            <Fact
              label={t('junta.form.points')}
              value={
                event.puntos > 0
                  ? t('meeting.points', { punts: event.puntos })
                  : t('meeting.noPoints')
              }
              frase
            />
          </Fets>
        </div>
      </div>
      {closed ? null : <MeetingRoster event={event} />}
      {peu}
      <div className={GUTTER}>
        {event.teaser === null ? null : <Text className="pt-8">{event.teaser}</Text>}
        {event.descripcion === null ? null : <Text className="pt-8">{event.descripcion}</Text>}
        {event.transport_info === null ? null : (
          <div className="pt-8">
            <h2 className="display text-d-xs">{t('event.transport')}</h2>
            <Text className="mt-3">{event.transport_info}</Text>
          </div>
        )}
        {event.tancada_at === null ? (
          <div className="pt-6">
            <Envia event={event} />
          </div>
        ) : null}
      </div>
      <MeetingActa event={event} />
    </>
  )
}

function Buida({ id, titol, ...nota }: ComponentProps<typeof Nota> & { readonly id: string }) {
  return (
    <main
      data-fitxa={id}
      className="with-tabbar min-h-dvh bg-app px-[12px] pt-[calc(var(--ds-safe-top-min)+20px)]"
    >
      <div data-tinta="negre" className="-ml-[2px] h-[68px]">
        <Torna />
      </div>
      <Nota as="h1" titol={titol} {...nota} />
    </main>
  )
}

/**
 * «Ja sóc dins», amb la fotografia que va fer l'escàner.
 *
 * Té component propi perquè la consulta de les nits només s'executi en un
 * esdeveniment on algú està fitxat, en lloc de a cada pàgina d'esdeveniment
 * per al botó que normalment no hi és.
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
        // La teva pròpia foto de la porta si n'hi ha, i el cartell si no:
        // totes dues són imatges d'aquella nit, i sempre n'existeix una.
        photo: await loadCardImage(entry === null ? cover : (urls.data?.get(entry) ?? cover)),
        // El dia i l'hora en què vas entrar, no el dia i l'hora en què va començar:
        // `formatDateLong` ja acaba en «a les 22:00», així que usar-lo aquí
        // imprimia dues hores diferents una al costat de l'altra.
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
 * La silueta de la pantalla: el cartell, uns fets i les tires, amb la mida que
 * tindran. Paper i no vermell, que encara no se sap de quina tinta és.
 */
function EventSkeleton() {
  return (
    <main className="amb-tires min-h-dvh bg-app">
      <Skeleton>
        <div data-tinta="paper">
          <Torna />
          <div className="cartell-fitxa animate-pulse bg-surface-3" />
        </div>
        <div className={`space-y-6 pt-8 ${GUTTER}`}>
          <SkeletonBar w="w-[84%]" h="h-[42px]" />
          <SkeletonBar w="w-[62%]" h="h-[26px]" />
          <SkeletonBar w="w-[46%]" h="h-[26px]" />
        </div>
        <div data-tinta="paper" className="peu-tires">
          <div className="tires">
            {[0, 1, 2].map((i) => (
              <div key={i} className="tira-forat">
                <span className="tira" />
              </div>
            ))}
          </div>
        </div>
      </Skeleton>
    </main>
  )
}
