import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'

import { eventKeys, fetchEvent, formatMoney, formatPrice } from '@/features/event/api'
import { fetchRoster, meetingKeys } from '@/features/event/meetingApi'
import { eventTitle } from '@/features/event/title'
import { MemberLink } from '@/features/member/MemberLink'
import { escolaLabel } from '@/features/member/escolaLabel'
import { memberSubtitle } from '@/features/member/subtitle'
import { formatDateTime } from '@/i18n/format'
import { INTL_LOCALE, toLocale } from '@/i18n/locales'
import { byName, matchesName } from '@/lib/nom'
import { errorKey } from '@/lib/errors'
import type { EventRow } from '@/lib/schema'
import { Avatar } from '@/ui/Avatar/Avatar'
import { Chevron } from '@/ui/Chevron/Chevron'
import { Confirm } from '@/ui/Confirm/Confirm'
import { Notice } from '@/ui/Notice/Notice'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { INPUT } from './formBits'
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

/** Qui ve a cada activitat i, si té preu, qui ha pagat. */

const GUTTER = 'px-[var(--ds-gutter)]'

export function PaymentsScreen() {
  const { t } = useTranslation()
  const { eventId } = useParams()

  const horizon = juntaHorizonIso()
  const events = useQuery({
    queryKey: juntaEventKeys.list(horizon),
    queryFn: () => fetchJuntaEvents(horizon),
  })

  // Si l'esdeveniment és més antic que la llista, es demana a part.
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

  // D'una reunió no hi ha diners ni cua: només qui ha dit que hi serà.
  const meeting = event?.tipo === 'reunio'
  const attendees = useQuery({
    queryKey: paymentKeys.attendees(event?.id ?? ''),
    queryFn: () => fetchAttendees(event?.id ?? ''),
    enabled: event !== null && !meeting,
  })
  const free = event !== null && (event.precio_cents ?? 0) === 0

  return (
    <main className="min-h-dvh bg-app pb-[calc(var(--ds-safe-bottom)+24px)] lg:mx-auto lg:max-w-[960px]">
      <JuntaHeader
        viaHistory
        to="/junta"
        label={t('junta.back')}
        title={t(free ? 'junta.payments.whoComes' : 'junta.payments.title')}
        senseTornar
      />

      <div className={`pt-3 ${GUTTER}`}>
        <Picker list={list} chosen={chosen} className="w-full" />
      </div>

      <div>
        {noLlegida(events) ? (
          <LecturaFallida query={events} />
        ) : events.isPending || (outside && single.isPending && !noLlegida(single)) ? (
          <PaidSkeleton head />
        ) : events.isError || (outside && single.isError) ? (
          <LecturaFallida query={events.isError ? events : single} />
        ) : event === null ? (
          // Si l’id de la URL no és a la llista, no es diu que no hi ha
          // esdeveniments.
          <p className={`pt-10 text-md text-fg-muted [text-wrap:pretty] ${GUTTER}`}>
            {t(list.length === 0 ? 'junta.noEvents' : 'junta.payments.notInList')}
          </p>
        ) : meeting ? (
          <QuiHiSera key={event.id} event={event} />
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
    </main>
  )
}

/** Sense numerar: les sol·licituds no van per ordre d'arribada. */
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

            {/* Refusar demana confirmació perquè no es pot desfer des de cap
                pantalla. */}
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

/** L'únic lloc on la cua té noms; el soci només veu la seva posició. */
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
 * Un `select` natiu. Si el triat no és a la llista, opció buida en lloc d'ensenyar el
 * primer.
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

  // El número només surt quan s'ha comptat: mentre carrega o amb error, un zero seria
  // fals.

  const [query, setQuery] = useState('')
  const [falten, setFalten] = useState(false)
  const pendents = rows.filter((r) => !r.pagado).length
  const shown = rows.filter(
    (r) => (!falten || !r.pagado) && matchesName(r.profiles?.nombre ?? '', query.trim()),
  )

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
        {head.free ? null : <h2 className="display text-d-s">{t(head.titleKey)}</h2>}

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

        {head.noticeKey === null ? null : (
          <Notice size="tight" className="mt-8 font-medium">
            {t(head.noticeKey)}
          </Notice>
        )}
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
        <>
          <div className={`pt-8 ${GUTTER}`}>
            {head.free ? null : (
              <div className="flex gap-4">
                {[false, true].map((nomes) => (
                  <button
                    key={String(nomes)}
                    type="button"
                    aria-pressed={falten === nomes}
                    onClick={() => setFalten(nomes)}
                    className={
                      'min-h-[46px] flex-1 px-3 text-md font-bold ' +
                      (falten === nomes
                        ? 'bg-brand-cta text-on-brand'
                        : 'border-[1.5px] border-[var(--ds-border-input)] bg-surface-1 text-fg-secondary')
                    }
                  >
                    {nomes
                      ? t('junta.payments.filterMissing', { n: pendents })
                      : t('junta.payments.filterAll')}
                  </button>
                ))}
              </div>
            )}
            <Cerca value={query} onChange={setQuery} />
          </div>

          {shown.length === 0 ? (
            <p className={`pt-10 text-md text-fg-muted [text-wrap:pretty] ${GUTTER}`}>
              {t(query.trim() === '' ? 'junta.payments.allPaid' : 'junta.members.noMatch')}
            </p>
          ) : (
            <ul className="mt-6">
              {shown.map((r) =>
                head.free ? (
                  <GuestRow key={r.id} row={r} />
                ) : (
                  <PaidRow
                    key={r.id}
                    row={r}
                    each={each}
                    busy={toggle.isPending}
                    error={toggle.isError && toggle.variables.id === r.id ? toggle.error : null}
                    onToggle={() => {
                      toggle.mutate({ id: r.id, pagado: !r.pagado })
                    }}
                  />
                ),
              )}
            </ul>
          )}
        </>
      )}
    </>
  )
}

function Cerca({
  value,
  onChange,
}: {
  readonly value: string
  readonly onChange: (value: string) => void
}) {
  const { t } = useTranslation()
  return (
    <input
      type="search"
      enterKeyHint="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={t('junta.members.search')}
      placeholder={t('junta.members.search')}
      autoComplete="off"
      autoCapitalize="off"
      spellCheck={false}
      className={INPUT}
    />
  )
}

/** Qui ha dit que hi serà. Només es llegeix: es marca en tancar la reunió. */
function QuiHiSera({ event }: { readonly event: EventRow }) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const [query, setQuery] = useState('')
  const roster = useQuery({
    queryKey: meetingKeys.roster(event.id),
    queryFn: () => fetchRoster(event.id),
  })

  if (noLlegida(roster)) return <LecturaFallida query={roster} />
  if (roster.data === undefined) return <PaidSkeleton />

  const venen = roster.data
    .filter((r) => r.estado === 'si' || r.estado === 'asistio')
    .sort((a, b) => byName(a.nombre, b.nombre))
  const shown = venen.filter((r) => matchesName(r.nombre, query.trim()))

  return (
    <>
      <section className={`pt-8 ${GUTTER}`}>
        <p className="mb-4 text-md font-semibold text-fg-secondary [overflow-wrap:anywhere]">
          {formatDateTime(new Date(event.starts_at), locale)} · {eventTitle(event.titulo)}
        </p>
        <p className="display text-d-xl tabular-nums">{venen.length}</p>
        <p className="mt-1 text-sm font-bold text-fg-muted">
          {t('junta.payments.saidYes', { count: venen.length })}
        </p>
        {venen.length === 0 ? null : <Cerca value={query} onChange={setQuery} />}
      </section>

      {venen.length === 0 ? null : shown.length === 0 ? (
        <p className={`pt-10 text-md text-fg-muted ${GUTTER}`}>{t('junta.members.noMatch')}</p>
      ) : (
        <ul className="mt-6">
          {shown.map((r) => (
            <GuestRow
              key={r.user_id}
              row={{
                id: r.user_id,
                user_id: r.user_id,
                pagado: false,
                estado: r.estado,
                profiles: {
                  nombre: r.nombre,
                  avatar_url: r.avatar_url,
                  escola: null,
                  curs: null,
                  extern: false,
                },
              }}
            />
          ))}
        </ul>
      )}
    </>
  )
}

/** L'estat es veu pel disc i l'import; la paraula és per al lector de pantalla. */
function PaidRow({
  row,
  each,
  busy,
  error,
  onToggle,
}: {
  readonly row: AttendeeRow
  readonly each: string | null
  readonly busy: boolean
  readonly error: unknown
  readonly onToggle: () => void
}) {
  const { t } = useTranslation()

  return (
    <li className="border-b border-surface-4">
      <button
        type="button"
        aria-pressed={row.pagado}
        disabled={busy}
        onClick={onToggle}
        className="flex min-h-[64px] w-full items-center gap-4 px-[var(--ds-gutter)] py-[10px] text-left"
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
          <span className="sr-only">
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
      {error === null ? null : (
        <p
          role="alert"
          className={`pb-5 text-md font-bold text-error [text-wrap:pretty] ${GUTTER}`}
        >
          {t(errorKey(error))}
        </p>
      )}
    </li>
  )
}

/**
 * No és un botó: en una activitat de franc no hi ha res a marcar. `pagado` no es toca.
 */
function GuestRow({ row }: { readonly row: AttendeeRow }) {
  const { t } = useTranslation()

  // Aquesta fila enllaça al perfil; la de pagament no, perquè ja és un botó.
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

/** La barra verda només surt si hi ha preu. */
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

/** Amb `head` inclou la capçalera, per a quan encara no se sap ni el títol. */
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
