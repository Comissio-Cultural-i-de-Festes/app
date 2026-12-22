import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'

import { eventKeys, fetchEvent, formatMoney, formatPrice } from '@/features/event/api'
import { eventTitle } from '@/features/event/title'
import { MemberLink } from '@/features/member/MemberLink'
import { escolaLabel } from '@/features/member/escolaLabel'
import { memberSubtitle } from '@/features/member/subtitle'
import { formatDateTime } from '@/i18n/format'
import { INTL_LOCALE, toLocale } from '@/i18n/locales'
import { byName } from '@/lib/nom'
import { errorKey } from '@/lib/errors'
import type { EventRow } from '@/lib/schema'
import { Avatar } from '@/ui/Avatar/Avatar'
import { Chevron } from '@/ui/Chevron/Chevron'
import { Confirm } from '@/ui/Confirm/Confirm'
import { Notice } from '@/ui/Notice/Notice'
import { NavRow } from '@/ui/Row/Row'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { JuntaHeader } from './JuntaHeader'
import { LecturaFallida } from './LecturaFallida'
import { noLlegida } from './noLlegida'
import { fetchJuntaEvents, juntaEventKeys, juntaHorizonIso } from './eventsApi'
import { paidHeader } from './payments'
import {
  type AttendeeRow,
  fetchAttendees,
  type Decision,
  decideRequest,
  fetchQueue,
  fetchRequests,
  letInFromQueue,
  paymentKeys,
  setPaid,
} from './paymentsApi'
import { Button } from '@/ui/Button/Button'

/**
 * Qui ha pagat, i qui porta això.
 *
 * Els diners es mouen en un altre lloc i sempre ha estat així. Això substitueix
 * el full de càlcul del mòbil del tresorer, així que una fila és un toc i el
 * total se'n deriva. Verd per a pagat, ambre per a pendent: el vermell de la
 * marca mai significa un problema en aquesta app, i a les quatre del matí amb
 * una llum dolenta les dues coses han de ser diferents en més que el to, així
 * que el pagat també porta un disc ple i el pendent un anell buit.
 *
 * Nomenar els administradors viu a la mateixa pantalla perquè el prototip ho
 * posa allà, i perquè les dues coses es fan assegut després d'un esdeveniment,
 * no dret a una porta.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

export function PaymentsScreen() {
  const { t } = useTranslation()
  const { eventId } = useParams()

  const horizon = juntaHorizonIso()
  const events = useQuery({
    queryKey: juntaEventKeys.list(horizon),
    queryFn: () => fetchJuntaEvents(horizon),
  })

  // UN ESDEVENIMENT DE FORA DE LA LLISTA ES VA A BUSCAR. Des de l'issue #28 s'hi
  // arriba des de la fitxa de qualsevol esdeveniment, i la llista només arriba
  // vuit hores enrere: cobrar la festa de la setmana passada a qui va pagar en
  // mà deia «ja no surt a la llista». Es busca sol i s'afegeix al selector, al
  // seu lloc del calendari. Si no existeix —esborrat, o un enllaç vell— sí que
  // queda la frase d'abans.
  const fromList = events.data ?? []
  const outside =
    eventId !== undefined && events.isSuccess && !fromList.some((e) => e.id === eventId)
  const single = useQuery({
    queryKey: eventKeys.one(eventId ?? ''),
    queryFn: () => fetchEvent(eventId ?? ''),
    enabled: outside,
  })
  const list =
    outside && single.data?.id === eventId
      ? [...fromList, single.data].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
      : fromList

  // Sense esdeveniment a la barra d'adreces vol dir el següent, que és el que
  // vol la junta nou de cada deu vegades. Canviar és un select i no una pantalla
  // pròpia: el segon esdeveniment del terme encara ha de ser accessible.
  const chosen = eventId ?? list[0]?.id ?? null
  const event = list.find((e) => e.id === chosen) ?? null

  // Mantenir la plantilla i les seves accions lligades a un registre resolt,
  // també mentre un enllaç directe encara s'està buscant.
  const attendees = useQuery({
    queryKey: paymentKeys.attendees(event?.id ?? ''),
    queryFn: () => fetchAttendees(event?.id ?? ''),
    enabled: event !== null,
  })

  return (
    <main className="min-h-dvh bg-app pb-[calc(var(--ds-safe-bottom)+24px)]">
      <JuntaHeader
        viaHistory
        to="/junta"
        label={t('junta.back')}
        title={t('junta.payments.title')}
        senseTornar
      />

      <div className={`pt-3 lg:px-14 ${GUTTER}`}>
        <Picker list={list} chosen={chosen} className="w-full" />
      </div>

      <div className="lg:grid lg:grid-cols-[1fr_340px] lg:items-start lg:gap-15 lg:px-14 lg:pb-16">
        <div>
          {noLlegida(events) ? (
            <LecturaFallida query={events} />
          ) : events.isPending || (outside && single.isPending && !noLlegida(single)) ? (
            <PaidSkeleton head />
          ) : events.isError || (outside && single.isError) ? (
            <LecturaFallida query={events.isError ? events : single} />
          ) : event === null ? (
            // DUES BUIDORS DIFERENTS. «Encara no hi ha res al calendari» amb el
            // selector de set esdeveniments dibuixat just a sobre era la frase
            // que es llegia quan l'id de la URL no era a la llista, i deia una
            // cosa que la mateixa pantalla desmentia. Qui hi arriba així ve
            // d'una fila del rebedor, o sigui que el que li falta és per on
            // continuar, no que se li digui que creï el primer esdeveniment.
            <p className={`pt-10 text-md text-fg-muted [text-wrap:pretty] ${GUTTER}`}>
              {t(list.length === 0 ? 'junta.noEvents' : 'junta.payments.notInList')}
            </p>
          ) : (
            <Fragment key={event.id}>
              {/* A dalt: sota la llista de qui ve quedarien pantalles avall. */}
              <Requests eventId={event.id} />
              <Queue
                eventId={event.id}
                places={event.plazas}
                going={attendees.data?.length ?? null}
              />
              <PaidList
                event={event}
                rows={[...(attendees.data ?? [])].sort((a, b) =>
                  byName(a.profiles?.nombre ?? '', b.profiles?.nombre ?? ''),
                )}
                loading={attendees.isPending && !noLlegida(attendees)}
                failed={noLlegida(attendees) || attendees.isError ? attendees : null}
              />
            </Fragment>
          )}
        </div>
        <WhoRuns />
      </div>
    </main>
  )
}

/**
 * Les persones que han demanat una plaça, i les dues paraules que els responen.
 *
 * Per sobre de la llista d'espera i no barrejades amb ella, perquè no són la
 * mateixa pregunta. La llista és «algú altre tenia l'última plaça, la deixes
 * entrar?»; això és «qui ve, en absolut», i té un no tant com un sí.
 *
 * Sense numerar. La llista és per ordre d'arribada i això no ho és, i un rang
 * a l'esquerra afirmaria una regla que ningú no ha acordat.
 */
function Requests({ eventId }: { readonly eventId: string }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [note, setNote] = useState<Decision | null>(null)
  // Qui està esperant resposta al «segur?», si n'hi ha cap.
  const [refusing, setRefusing] = useState<string | null>(null)

  const requests = useQuery({
    queryKey: paymentKeys.requests(eventId),
    queryFn: () => fetchRequests(eventId),
  })

  const decide = useMutation({
    mutationFn: (v: { readonly userId: string; readonly accepta: boolean }) =>
      decideRequest(eventId, v.userId, v.accepta),
    onSuccess: async (result) => {
      // `sense_places` i `no_demanat` són respostes, no errors, així que es diuen
      // en veu alta en lloc d'arribar com una línia vermella genèrica.
      setNote(result === 'si' || result === 'rebutjat' ? null : result)
      setRefusing(null)
      await client.invalidateQueries({ queryKey: paymentKeys.requests(eventId) })
      await client.invalidateQueries({ queryKey: paymentKeys.attendees(eventId) })
    },
  })

  // Res en absolut en un esdeveniment normal: un encapçalament que no vol dir
  // res en nou de cada deu esdeveniments és un que la gent deixa de llegir.
  const rows = requests.data ?? []
  if (noLlegida(requests)) {
    return (
      <section className={`pt-14 ${GUTTER}`}>
        <h2 className="display text-d-s">{t('junta.payments.requestsTitle')}</h2>
        <LecturaFallida query={requests} className="mt-4" />
      </section>
    )
  }
  if (requests.isPending || rows.length === 0) return null

  return (
    <section className={`pt-14 ${GUTTER}`}>
      <h2 className="display text-d-s">{t('junta.payments.requests', { count: rows.length })}</h2>
      <p className="mt-4 text-sm text-fg-muted [text-wrap:pretty]">
        {t('junta.payments.requestsSub')}
      </p>

      <ul className="mt-7">
        {rows.map((r) => (
          <li
            key={r.id}
            className="flex min-h-[64px] flex-wrap items-center gap-4 border-b border-surface-4 py-6"
          >
            <MemberLink
              userId={r.user_id}
              label={t('junta.payments.title')}
              className="flex min-h-[44px] min-w-0 flex-[1_1_12rem] items-center gap-4 text-fg no-underline"
            >
              <Avatar src={r.profiles?.avatar_url ?? null} size={36} />
              <span className="min-w-0 flex-1">
                <PaymentMemberName profile={r.profiles} />
              </span>
            </MemberLink>
            {refusing === r.id ? null : (
              <span className="ml-auto flex min-w-0 flex-wrap items-center gap-3">
                <Button
                  size="sm"
                  disabled={decide.isPending}
                  onClick={() => {
                    setNote(null)
                    decide.mutate({ userId: r.user_id, accepta: true })
                  }}
                >
                  {t('junta.payments.confirmIn')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={decide.isPending}
                  onClick={() => {
                    setNote(null)
                    setRefusing(r.id)
                  }}
                >
                  {t('junta.payments.refuse')}
                </Button>
              </span>
            )}

            {/* DIR QUE NO SÍ QUE PREGUNTA, i dir que sí no. No és simetria mal
                entesa: acceptar algú es pot desfer traient-lo de la llista, i
                refusar-lo el treu d'aquesta secció per sempre —no hi ha cap
                pantalla que torni a posar una petició refusada—. I els dos
                botons són germans en una fila de 390px.
                El mateix panell que la baixa d'un soci: s'obre a la fila, sense
                diàleg i sense atrapar el focus. */}
            {refusing === r.id ? (
              <Confirm
                className="w-full"
                cta={t('junta.payments.refuse')}
                cancel={t('actions.cancel')}
                busy={decide.isPending}
                onConfirm={() => {
                  decide.mutate({ userId: r.user_id, accepta: false })
                }}
                onCancel={() => {
                  setRefusing(null)
                }}
              >
                <p className="text-sm-lo text-[var(--ds-text-muted-lo)] [overflow-wrap:anywhere] [text-wrap:pretty]">
                  {t('junta.payments.refuseSure', { nombre: r.profiles?.nombre ?? '—' })}
                </p>
              </Confirm>
            ) : null}
          </li>
        ))}
      </ul>

      {note === null ? null : (
        <p role="alert" className="pt-6 text-md font-bold text-warning [text-wrap:pretty]">
          {t(note === 'sense_places' ? 'junta.payments.noRoomLeft' : 'junta.payments.gone')}
        </p>
      )}

      {decide.isError ? (
        <p role="alert" className="pt-6 text-md font-bold text-error">
          {t(errorKey(decide.error))}
        </p>
      ) : null}
    </section>
  )
}

/**
 * La llista d'espera, i deixar-hi entrar algú.
 *
 * La vista del soci és deliberadament cega: veus la teva pròpia posició i
 * quants n'hi ha esperant, mai qui. Aquesta és l'altra meitat: l'únic lloc on
 * la cua existeix com a llista de noms, i l'únic on algú pot treure algú de
 * la cua, cosa que la junta fa a mà a posta.
 */
function Queue({
  eventId,
  places,
  going,
}: {
  readonly eventId: string
  readonly places: number | null
  /** `null` mentre no se sap qui ve. */
  readonly going: number | null
}) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [asking, setAsking] = useState<string | null>(null)
  // La base no mira el límit en aquest camí: passar-ne es pregunta aquí.
  const full = places !== null && (going === null || going >= places)

  const queue = useQuery({
    queryKey: paymentKeys.queue(eventId),
    queryFn: () => fetchQueue(eventId),
  })

  const letIn = useMutation({
    mutationFn: (attendanceId: string) => letInFromQueue(attendanceId),
    onSuccess: async () => {
      setAsking(null)
      await client.invalidateQueries({ queryKey: paymentKeys.queue(eventId) })
      await client.invalidateQueries({ queryKey: paymentKeys.attendees(eventId) })
    },
  })

  // Res en absolut quan no hi ha ningú esperant: un encapçalament de «llista
  // d'espera» buit a cada esdeveniment seria una secció que no vol dir res el
  // 90% de les vegades.
  if (noLlegida(queue)) {
    return (
      <section className={`pt-14 ${GUTTER}`}>
        <h2 className="display text-d-s">{t('junta.payments.queueTitle')}</h2>
        <LecturaFallida query={queue} className="mt-4" />
      </section>
    )
  }
  if (queue.isPending || (queue.data?.length ?? 0) === 0) return null

  return (
    <section className={`pt-14 ${GUTTER}`}>
      <h2 className="display text-d-s">
        {t('junta.payments.queue', { count: queue.data?.length ?? 0 })}
      </h2>
      <p className="mt-4 text-sm text-fg-muted [text-wrap:pretty]">
        {t('junta.payments.queueSub')}
      </p>
      {places === null || going === null ? null : (
        <p className="mt-3 text-md font-bold">
          {t('junta.payments.seats', { going, total: places })}
        </p>
      )}

      <ul className="mt-7">
        {queue.data?.map((r, index) => (
          <li
            key={r.id}
            className="flex min-h-[64px] flex-wrap items-center gap-4 border-b border-surface-4 py-6"
          >
            <div className="flex min-w-0 flex-[1_1_12rem] items-center gap-4">
              <span className="tabular w-[22px] flex-none text-md font-bold text-fg-muted">
                {index + 1}
              </span>
              <MemberLink
                userId={r.user_id}
                label={t('junta.payments.title')}
                className="flex min-h-[44px] min-w-0 flex-1 items-center gap-4 text-fg no-underline"
              >
                <Avatar src={r.profiles?.avatar_url ?? null} size={36} />
                <span className="min-w-0 flex-1">
                  <PaymentMemberName profile={r.profiles} />
                </span>
              </MemberLink>
            </div>
            {asking === r.id ? (
              <Confirm
                className="w-full"
                cta={t('junta.invites.letIn')}
                cancel={t('actions.cancel')}
                busy={letIn.isPending}
                onConfirm={() => {
                  letIn.mutate(r.id)
                }}
                onCancel={() => {
                  setAsking(null)
                }}
              >
                <p className="text-sm-lo text-fg-muted-lo [text-wrap:pretty]">
                  {going === null
                    ? t('junta.payments.seatsUnknown')
                    : t('junta.payments.fullSure', { going, total: places })}
                </p>
              </Confirm>
            ) : (
              <Button
                size="sm"
                className="ml-auto"
                disabled={letIn.isPending}
                onClick={() => {
                  if (full) setAsking(r.id)
                  else letIn.mutate(r.id)
                }}
              >
                {t('junta.invites.letIn')}
              </Button>
            )}
          </li>
        ))}
      </ul>

      {letIn.isError ? (
        <p role="alert" className="pt-6 text-md font-bold text-error">
          {t(errorKey(letIn.error))}
        </p>
      ) : null}
    </section>
  )
}

/**
 * Which event is being settled up.
 *
 * A native select on purpose: on a phone it is the system wheel, which beats
 * anything a list of forty events could be made to do with one thumb, and on a
 * laptop it takes the keyboard for free.
 *
 * I QUAN EL TRIAT NO ÉS A LA LLISTA, HI VA UN BUIT I NO EL PRIMER. Un `select`
 * amb un `value` que no és cap de les seves opcions ensenya la primera, o sigui
 * que la pantalla que diu «aquest esdeveniment ja no surt a la llista» tenia a
 * sobre el títol d'un altre esdeveniment pintat com si estigués triat. Les dues
 * coses no poden ser certes alhora, i la que la junta creurà és la de dalt,
 * perquè és la que sembla un estat i no un avís. L'opció buida va deshabilitada
 * perquè és un lloc on el selector es troba, no un lloc on es pot anar.
 */
function Picker({
  list,
  chosen,
  className = '',
}: {
  readonly list: readonly EventRow[]
  readonly chosen: string | null
  readonly className?: string
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const navigate = useNavigate()

  if (list.length === 0) return null

  const known = list.some((e) => e.id === chosen)

  return (
    <label className="flex min-h-[44px] min-w-0 items-center">
      <span className="sr-only">{t('junta.payments.pickEvent')}</span>
      <select
        value={known ? (chosen ?? '') : ''}
        onChange={(e) => {
          void navigate(`/junta/pagaments/${e.target.value}`, { replace: true })
        }}
        className={`eyebrow min-h-[44px] min-w-0 truncate bg-transparent text-fg ${className}`}
      >
        {known ? null : (
          <option value="" disabled>
            {t('junta.payments.pickPrompt')}
          </option>
        )}
        {list.map((e) => (
          <option key={e.id} value={e.id}>
            {eventTitle(e.titulo)} · {formatDateTime(new Date(e.starts_at), locale)}
          </option>
        ))}
      </select>
    </label>
  )
}

function PaidList({
  event,
  rows,
  loading,
  failed,
}: {
  readonly event: EventRow
  readonly rows: readonly AttendeeRow[]
  readonly loading: boolean
  readonly failed: { readonly error: unknown; readonly refetch: () => unknown } | null
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const client = useQueryClient()
  const priceCents = event.precio_cents ?? 0

  // Què respon aquesta pantalla, que no és la mateixa pregunta segons si hi ha
  // preu. Viu fora del component perquè és la decisió i no el dibuix.
  const head = paidHeader(priceCents, rows)
  // Un esdeveniment gratuït no té diners que comptar, així que tota la meitat
  // verda desapareix en lloc de quedar-se allà dient «0 €».
  const each = formatPrice(priceCents, INTL_LOCALE[locale])
  const total = each === null ? null : formatMoney(head.n * priceCents, INTL_LOCALE[locale])

  // EL NÚMERO GRAN NOMÉS SURT QUAN ESTÀ COMPTAT. `rows` arriba buit mentre la
  // consulta d'apuntats vola i també quan ha petat, i a la branca de franc
  // aquell número ÉS la gent: es llegia «QUI VE / 0 / que han dit que sí», un
  // zero indistingible de la veritat, amb la silueta de la llista a sota i cap
  // avís. El títol i l'avís sí que es queden: els decideix el preu, que ja ha
  // tornat amb l'esdeveniment.
  // Amb error no hi va silueta: la silueta promet que allò arribarà, i no
  // arribarà. Hi va el buit, i l'avís de sota diu què ha passat.

  const toggle = useMutation({
    mutationFn: ({ id, pagado }: { id: string; pagado: boolean }) => setPaid(id, pagado),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: paymentKeys.attendees(event.id) })
    },
  })

  return (
    <>
      <section className={`pt-8 ${GUTTER}`}>
        <p className="mb-4 text-md font-semibold text-fg-secondary [overflow-wrap:anywhere]">
          {formatDateTime(new Date(event.starts_at), locale)} · {eventTitle(event.titulo)}
        </p>
        <h2 className="display text-d-s">{t(head.titleKey)}</h2>

        {loading ? (
          <Skeleton>
            <CountSkeleton money={each !== null} />
          </Skeleton>
        ) : failed !== null ? null : (
          <div className="mt-7 flex items-end gap-7">
            <div>
              <p className="display text-d-xl tabular-nums">{head.n}</p>
              <p className="mt-1 text-sm font-bold text-fg-muted">
                {t(head.subKey, { count: head.subCount })}
              </p>
            </div>
            {each === null || total === null ? null : (
              <div className="flex-1 pb-2">
                <p className="text-xl font-extrabold tracking-[-0.02em] text-success">{total}</p>
                <p className="mt-1 text-sm font-semibold text-fg-muted [text-wrap:pretty]">
                  {t('junta.payments.eachOne', { price: each })}
                </p>
              </div>
            )}
          </div>
        )}

        <Notice size="tight" className="mt-8 font-medium">
          {t(head.noticeKey)}
        </Notice>
      </section>

      {loading ? (
        <PaidSkeleton />
      ) : failed !== null ? (
        <LecturaFallida query={failed} />
      ) : rows.length === 0 ? (
        <p className={`pt-10 text-md text-fg-muted [text-wrap:pretty] ${GUTTER}`}>
          {t('junta.payments.nobody')}
        </p>
      ) : (
        <ul className="mt-10">
          {rows.map((r) =>
            head.free ? (
              <GuestRow key={r.id} row={r} />
            ) : (
              <PaidRow
                key={r.id}
                row={r}
                each={each}
                busy={toggle.isPending}
                onToggle={() => {
                  toggle.mutate({ id: r.id, pagado: !r.pagado })
                }}
              />
            ),
          )}
        </ul>
      )}

      {toggle.isError ? (
        <p role="alert" className={`pt-4 text-md font-bold text-error ${GUTTER}`}>
          {t(errorKey(toggle.error))}
        </p>
      ) : null}
    </>
  )
}

/**
 * Una fila que es toca: verd amb disc ple si ha pagat, ambre amb anella si no.
 *
 * Els dos estats s'han de distingir amb mala llum i de nit, o sigui que no es
 * diferencien només pel to: hi ha el disc, hi ha la paraula i hi ha l'import.
 */
function PaidRow({
  row,
  each,
  busy,
  onToggle,
}: {
  readonly row: AttendeeRow
  readonly each: string | null
  readonly busy: boolean
  readonly onToggle: () => void
}) {
  const { t } = useTranslation()

  return (
    <li>
      <button
        type="button"
        aria-pressed={row.pagado}
        disabled={busy}
        onClick={onToggle}
        className={
          `flex min-h-[64px] w-full items-center gap-4 border-b border-surface-4 ` +
          `px-[var(--ds-gutter)] py-[11px] text-left ` +
          (row.pagado ? 'bg-[var(--ds-bg-paid)]' : '')
        }
      >
        <span
          aria-hidden="true"
          className={
            'flex size-[26px] flex-none items-center justify-center rounded-full text-sm font-extrabold ' +
            (row.pagado
              ? 'bg-success text-[var(--ds-bg-app)]'
              : 'border-[1.5px] border-[var(--ds-border-input)]')
          }
        >
          {row.pagado ? '✓' : null}
        </span>
        <Avatar src={row.profiles?.avatar_url ?? null} size={36} />
        <span className="min-w-0 flex-1">
          <PaymentMemberName profile={row.profiles} />
          <span
            className={
              'mt-[2px] block text-sm-lo font-bold ' +
              (row.pagado ? 'text-success' : 'text-warning-deep')
            }
          >
            {row.pagado ? t('junta.payments.paid') : t('junta.payments.pending')}
          </span>
        </span>
        <span
          className={
            'flex-none text-right text-lg font-extrabold tabular-nums ' +
            (row.pagado ? 'text-success' : 'text-fg-dim')
          }
        >
          {row.pagado ? (each ?? '✓') : '—'}
        </span>
      </button>
    </li>
  )
}

/**
 * La mateixa persona quan no hi ha res a cobrar: un nom, i prou.
 *
 * NO ÉS UN BOTÓ. Marcar algú com a pagat en una activitat de franc no vol dir
 * res, i un botó que no vol dir res és pitjor que cap: es toca sense voler i
 * escriu. El que hi havia a la segona línia —PAGAT o PENDENT— el substitueixen
 * l'escola i el curs, que és el que la junta mira quan repassa qui ve.
 *
 * `attendances.pagado` no es toca: si l'activitat passa a tenir preu, el que
 * s'hagués marcat abans hi continua sent i aquestes files tornen a ser botons.
 */
function GuestRow({ row }: { readonly row: AttendeeRow }) {
  const { t } = useTranslation()

  // LA CARA PORTA AL PERFIL, com al rànquing, a «qui hi ha dins», als cotxes i a
  // les idees. Aquesta fila era l'excepció i no per cap motiu: és l'única del
  // repositori que pinta un soci sencer —cara, nom, escola i curs— i el deixava
  // com a text mort. La fila de qui ha pagat no pot fer-ho, perquè aquella fila
  // JA és un botó —marcar el pagament— i un enllaç a dins d'un botó el navegador
  // el treu de dins; aquesta no fa res, i per això pot ser una porta.
  return (
    <li>
      <MemberLink
        userId={row.user_id}
        label={t('junta.payments.title')}
        className={
          `flex min-h-[64px] items-center gap-4 border-b border-surface-4 ` +
          `px-[var(--ds-gutter)] py-[11px] text-fg no-underline`
        }
      >
        <Avatar src={row.profiles?.avatar_url ?? null} size={36} />
        <span className="min-w-0 flex-1">
          <PaymentMemberName profile={row.profiles} />
        </span>
        <Chevron />
      </MemberLink>
    </li>
  )
}

/** Escola i curs ajuden a identificar la persona abans de tocar una fila. */
function PaymentMemberName({ profile }: { readonly profile: AttendeeRow['profiles'] }) {
  const { t } = useTranslation()
  const line = memberSubtitle({
    escola: profile == null ? null : escolaLabel(profile, t),
    curs: profile?.curs == null ? null : t(`onboarding.year.${profile.curs}`),
    grau: null,
    cua: null,
  })

  return (
    <>
      <span className="block text-base font-semibold [overflow-wrap:anywhere]">
        {profile?.nombre ?? '—'}
      </span>
      {line === '' ? null : (
        <span className="mt-[2px] block text-sm-lo text-[var(--ds-text-muted-lo)] [overflow-wrap:anywhere]">
          {line}
        </span>
      )}
    </>
  )
}

/**
 * El número gran mentre encara s'està comptant.
 *
 * La mateixa silueta que porta `PaidSkeleton head` a dins, treta fora perquè
 * aquí es fa servir sola: el títol i l'avís ja se saben —els decideix el preu—
 * i l'únic que falta és el recompte. La meitat dels diners hi surt o no segons
 * si n'hi ha, perquè una barra verda a una activitat de franc prometria un
 * import que no arribarà mai.
 */
function CountSkeleton({ money }: { readonly money: boolean }) {
  return (
    <div className="mt-7 flex items-end gap-7">
      <div>
        <SkeletonBar w="w-[54px]" h="h-[51px]" />
        <SkeletonBar w="w-[80px]" h="h-[12px]" className="mt-1" />
      </div>
      {money ? (
        <div className="flex-1 pb-2">
          <SkeletonBar w="w-[45%]" h="h-[20px]" />
          <SkeletonBar w="w-[70%]" h="h-[12px]" className="mt-1" />
        </div>
      ) : null}
    </div>
  )
}

/**
 * Els qui han pagat, i —amb `head`— també la capçalera que hi va a sobre.
 *
 * Són dos estats de càrrega diferents amb la mateixa silueta a sota: el de
 * fora espera l'esdeveniment i encara no sap ni el títol; el de dins ja el té
 * i només li falten els assistents. Un sol component amb un interruptor, i no
 * dos que es poden separar.
 */
function PaidSkeleton({ head = false }: { readonly head?: boolean }) {
  return (
    <Skeleton>
      {head ? (
        <div className={`pt-8 ${GUTTER}`}>
          <SkeletonBar w="w-[72%]" h="h-[38px]" />
          {/* Amb diners: d'aquí encara no se sap ni el preu, i una silueta no
              afirma cap import — només que allà hi anirà alguna cosa. */}
          <CountSkeleton money />
          <SkeletonBar w="w-full" h="h-[62px]" className="mt-8" />
        </div>
      ) : null}

      <div className="mt-10">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="flex min-h-[56px] items-center gap-4 border-b border-surface-4 px-[var(--ds-gutter)] py-[11px]"
          >
            <SkeletonBar w="w-[26px]" h="h-[26px]" className="flex-none rounded-full" />
            <SkeletonBar w="w-[36px]" h="h-[36px]" className="flex-none rounded-round" />
            <div className="min-w-0 flex-1">
              <SkeletonBar w="w-[58%]" h="h-[15px]" />
              <SkeletonBar w="w-[34%]" h="h-[10px]" className="mt-[2px]" />
            </div>
            <SkeletonBar w="w-[42px]" h="h-[18px]" className="flex-none" />
          </div>
        ))}
      </div>
    </Skeleton>
  )
}

/** Qui la porta: cara amb anella, nom, escola, i el xip del càrrec. */

/**
 * Qui la porta, en una línia.
 *
 * Aquí hi havia el bloc sencer: la llista d'admins, el cercador de socis i
 * l'únic botó de tota l'app que sabia nomenar algú. Els rols i els diners no
 * tenen res a veure —hi eren junts perquè les dues coses les fa la junta i
 * cabien a la mateixa pantalla— i el resultat era que per nomenar un admin
 * calia passar per la llista de qui ha pagat.
 *
 * Es queda l'enllaç, i no res, perquè és on la gent ho ha après a buscar.
 */
function WhoRuns() {
  const { t } = useTranslation()

  return (
    <section className="mt-14 border-t border-surface-5 pt-9 lg:mt-0 lg:border-t-0">
      <div className={GUTTER}>
        <h2 className="display text-d-s">{t('junta.payments.whoRuns')}</h2>
        <NavRow
          to="/junta/rols"
          title={t('junta.roles.title')}
          sub={t('junta.roles.rowSub')}
          className="mt-7"
        />
      </div>
    </section>
  )
}
