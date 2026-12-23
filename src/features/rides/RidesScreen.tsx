import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { env } from '@/config/env'
import { doorKeys } from '@/features/door/api'
import { eventKeys, fetchEvent } from '@/features/event/api'
import { eventPhase } from '@/features/event/phase'
import { titleIsHidden } from '@/features/event/title'
import { esApuntat } from '@/features/event/viatger'
import { fetchSummaries, homeKeys } from '@/features/home/api'
import { dayStartIso, summaryOf } from '@/features/home/summary'
import { fetchPointValues } from '@/features/junta/eventFormApi'
import { JuntaHeader } from '@/features/junta/JuntaHeader'
import { useUserId } from '@/features/session/useUserId'
import { formatTime, formatWeekdayLong } from '@/i18n/format'
import { type Locale, toLocale } from '@/i18n/locales'
import { errorKey } from '@/lib/errors'
import { Button, ButtonLink } from '@/ui/Button/Button'
import { Nota } from '@/ui/Nota/Nota'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { type JoinResult, type Ride, fetchRides, joinRide, leaveRide, rideKeys } from './api'
import { CarDrawing } from './CarDrawing'
import { rideReward } from './reward'
import { deNom } from './deNom'

/** Una fila per cotxe, sense desplaçament lateral. Buit i fallat es diuen diferent. */

const GUTTER = 'px-[var(--ds-gutter)]'

export function RidesScreen() {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const { eventId } = useParams()
  const id = eventId ?? ''
  const meId = useUserId()
  const client = useQueryClient()
  const [note, setNote] = useState<JoinResult | null>(null)
  const [now] = useState(() => Date.now())

  const event = useQuery({
    queryKey: eventKeys.one(id),
    queryFn: () => fetchEvent(id),
    enabled: id !== '',
  })
  const rides = useQuery({
    queryKey: rideKeys.list(id),
    queryFn: () => fetchRides(id),
    enabled: id !== '',
  })
  const values = useQuery({ queryKey: doorKeys.pointValues(), queryFn: fetchPointValues })

  const desde = dayStartIso(new Date(now))
  const summaries = useQuery({
    queryKey: homeKeys.summaries([id], desde),
    queryFn: () => fetchSummaries([id], desde),
    enabled: id !== '',
  })
  const mine = summaryOf(summaries.data ?? [], id).mine
  // Es pot pujar a un cotxe sense anar al pla: només es recorda que no és el mateix.
  const senseDir =
    summaries.isSuccess &&
    !esApuntat(mine) &&
    mine !== 'rebutjat' &&
    event.data != null &&
    !titleIsHidden(event.data.titulo) &&
    eventPhase(event.data.starts_at, event.data.ends_at, now) !== 'over'

  const reward = rideReward(values.data)
  const points = reward === null ? '' : t('units.points', { count: reward })

  const join = useMutation({
    mutationFn: joinRide,
    onSuccess: async (result) => {
      // Tot excepte `a_dins` és una resposta que val la pena llegir, no una fallada.
      setNote(result === 'a_dins' ? null : result)
      await client.invalidateQueries({ queryKey: rideKeys.list(id) })
    },
  })
  const leave = useMutation({
    mutationFn: (rideId: string) => leaveRide(rideId, meId),
    onSuccess: async () => {
      setNote(null)
      await client.invalidateQueries({ queryKey: rideKeys.list(id) })
    },
  })

  const rows = rides.data ?? []
  // La resposta surt dins del cotxe tocat. Si el cotxe ja no hi és, surt a dalt.
  const noteRide = note === null ? null : (join.variables ?? null)
  const errorRide = join.isError ? join.variables : leave.isError ? leave.variables : null
  const noteText = note === null ? null : t(`rides.${noteKey(note)}`)
  const errorText = errorRide === null ? null : t(errorKey(join.error ?? leave.error))
  const gone = (rideId: string | null) => rideId !== null && !rows.some((r) => r.id === rideId)
  const seatsLeft = rows.reduce((n, r) => n + Math.max(0, r.places - r.seats.length), 0)

  return (
    <main className="with-tabbar min-h-dvh bg-app">
      <JuntaHeader
        viaHistory
        to={`/esdeveniment/${id}`}
        label={event.data?.titulo ?? t('actions.back')}
        title={t('rides.title')}
      />

      <div className={`pt-6 ${GUTTER}`}>
        <p className="text-base text-fg-secondary [text-wrap:pretty]">
          {rides.isSuccess && rows.length > 0
            ? `${t('rides.cars', { count: rows.length })} · ${
                seatsLeft === 0 ? t('rides.seatsNone') : t('rides.seatsLeft', { count: seatsLeft })
              }`
            : t('rides.lede')}
        </p>

        {senseDir ? (
          <div className="mt-5 text-md font-bold [text-wrap:pretty]">
            <p>{t('rides.notGoing')}</p>
            <Link
              to={`/esdeveniment/${id}`}
              className="inline-flex min-h-[44px] items-center text-fg underline decoration-2 underline-offset-4"
            >
              {t('rides.notGoingLink')}
            </Link>
          </div>
        ) : null}

        {/* Mai no espera la llista: algú que ha vingut aquí per oferir un cotxe no s'ha
            de retardar per un recompte. */}
        <ButtonLink
          variant="secondary"
          size="sm"
          className="mt-6"
          to={`/esdeveniment/${id}/cotxes/nou`}
        >
          {points === '' ? t('rides.offerShort') : t('rides.offer', { points })}
        </ButtonLink>

        <Resposta
          note={gone(noteRide) ? noteText : null}
          error={gone(errorRide) ? errorText : null}
        />
      </div>

      {rides.isPending ? (
        <>
          <p className={`pt-9 text-sm text-fg-muted ${GUTTER}`}>{t('rides.loading')}</p>
          <RidesSkeleton />
        </>
      ) : rides.isError ? (
        <Failed error={rides.error} onRetry={() => void rides.refetch()} />
      ) : rows.length === 0 ? (
        <Empty points={points} eventId={id} />
      ) : (
        <>
          {rows.map((ride) => (
            <Card
              key={ride.id}
              ride={ride}
              meId={meId}
              locale={locale}
              from={event.data?.titulo ?? t('nav.home')}
              endsAt={event.data?.ends_at ?? null}
              jaHiHaAnat={
                ride.sentit === 'anada' &&
                event.data != null &&
                eventPhase(event.data.starts_at, event.data.ends_at, now) === 'over'
              }
              busy={join.isPending || leave.isPending}
              sending={
                join.isPending && join.variables === ride.id
                  ? 'join'
                  : leave.isPending && leave.variables === ride.id
                    ? 'leave'
                    : null
              }
              note={ride.id === noteRide ? noteText : null}
              error={ride.id === errorRide ? errorText : null}
              onJoin={() => {
                setNote(null)
                leave.reset()
                join.mutate(ride.id)
              }}
              onLeave={() => {
                setNote(null)
                join.reset()
                leave.mutate(ride.id)
              }}
            />
          ))}
        </>
      )}
    </main>
  )
}

/** Quina frase rep un veredicte. `a_dins` mai no hi arriba. */
function noteKey(result: JoinResult): string {
  if (result === 'sense_places') return 'noRoom'
  if (result === 'ja_hi_ets') return 'alreadyIn'
  if (result === 'altre_cotxe') return 'otherCar'
  if (result === 'ets_el_conductor') return 'imDriver'
  return 'gone'
}

/** El que ha contestat el servidor en pujar o baixar. */
function Resposta({
  note,
  error,
}: {
  readonly note: string | null
  readonly error: string | null
}) {
  return (
    <>
      {note === null ? null : (
        <p role="status" className="pt-5 text-md font-bold text-warning [text-wrap:pretty]">
          {note}
        </p>
      )}
      {error === null ? null : (
        <p role="alert" className="pt-5 text-md font-bold text-error [text-wrap:pretty]">
          {error}
        </p>
      )}
    </>
  )
}

function Card({
  ride,
  meId,
  locale,
  from,
  endsAt,
  jaHiHaAnat,
  busy,
  sending,
  note,
  error,
  onJoin,
  onLeave,
}: {
  readonly ride: Ride
  readonly meId: string
  readonly locale: Locale
  /** El nom d'aquesta activitat, que viatja fins a les cares del dibuix. */
  readonly from: string
  readonly endsAt: string | null
  /** Només era d'anada i l'activitat ja s'ha acabat. */
  readonly jaHiHaAnat: boolean
  readonly busy: boolean
  readonly sending: 'join' | 'leave' | null
  readonly note: string | null
  readonly error: string | null
  readonly onJoin: () => void
  readonly onLeave: () => void
}) {
  const { t } = useTranslation()
  const free = Math.max(0, ride.places - ride.seats.length)
  const mySeat = ride.seats.find((s) => s.user_id === meId) ?? null
  const iAmIn = mySeat !== null && mySeat.estat === 'a_dins'
  const heldForMe = mySeat !== null && mySeat.estat === 'convidat'
  const iDrive = ride.driver_id === meId
  const driverName = ride.driver?.nombre ?? ''
  const when = ride.hora_sortida === null ? null : new Date(ride.hora_sortida)
  const moment = (d: Date) => `${formatWeekdayLong(d, locale)} ${formatTime(d, locale)}`

  return (
    <section className={`mt-8 border-t-[3px] border-fg pt-6 pb-4 ${GUTTER}`}>
      <div className="flex items-baseline justify-between gap-5">
        <h2 className="display text-d-s [text-wrap:balance]">
          {iDrive
            ? t('rides.myCar')
            : t('rides.carOf', {
                who: locale === 'ca' ? deNom(driverName) : driverName,
              })}
        </h2>
        <span className="flex-none text-md font-bold">
          {free === 0 ? t('rides.full') : t('rides.seatsLeft', { count: free })}
        </span>
      </div>

      <CarDrawing ride={ride} meId={meId} from={from} />

      <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-4">
        <Fact label={t('rides.from')} value={ride.origen} />
        <Fact
          label={t(`rides.sentit.${ride.sentit}`)}
          value={
            when === null
              ? '—'
              : ride.sentit === 'anada_tornada'
                ? t('rides.outAt', { when: moment(when) })
                : moment(when)
          }
        />
        {/* El cotxe només desa l'hora de sortida: de la tornada se sap quan
            s'acaba l'activitat. */}
        {ride.sentit === 'anada_tornada' && endsAt !== null ? (
          <Fact label={t('rides.ends')} value={moment(new Date(endsAt))} />
        ) : null}
      </dl>

      {ride.notes === null ? null : (
        <p className="mt-6 text-sm text-fg-secondary [text-wrap:pretty]">{ride.notes}</p>
      )}

      {/* Algú està guardant aquest seient per a mi. Agafar-lo és el mateix botó que
          a tot arreu (join_ride reconeix el seient reservat i el converteix),
          però val la pena dir qui, perquè per això hi és. */}
      {heldForMe ? (
        <div className="mt-7 bg-surface-3 px-6 py-6">
          <p className="text-md font-bold [text-wrap:balance]">{t('rides.yourSeat')}</p>
          <p className="mt-3 text-sm text-fg-secondary [text-wrap:pretty]">
            {t('rides.yourSeatSub', { who: ride.driver?.nombre ?? '' })}
          </p>
          <div className="mt-6 flex flex-wrap gap-4">
            <Button size="sm" className="flex-1" disabled={busy} onClick={onJoin}>
              {sending === 'join' ? t('state.updating') : t('rides.takeIt')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="flex-none"
              disabled={busy}
              onClick={onLeave}
            >
              {sending === 'leave' ? t('state.updating') : t('rides.declineIt')}
            </Button>
          </div>
        </div>
      ) : iDrive ? (
        <ButtonLink
          variant="secondary"
          className="mt-7"
          to={`/esdeveniment/${ride.event_id}/cotxes/${ride.id}`}
        >
          {t('rides.mine')}
        </ButtonLink>
      ) : iAmIn ? (
        <Button variant="secondary" className="mt-7" disabled={busy} onClick={onLeave}>
          {sending === 'leave' ? t('state.updating') : t('rides.leave')}
        </Button>
      ) : jaHiHaAnat ? null : (
        <Button className="mt-7" disabled={busy || free === 0} onClick={onJoin}>
          {sending === 'join'
            ? t('state.updating')
            : free === 0
              ? t('rides.full')
              : t('rides.join')}
        </Button>
      )}

      <Resposta note={note} error={error} />

      {/* El passatger ha de saber abans de prémer que cedeix el telèfon. */}
      {iDrive || jaHiHaAnat ? null : (
        <p className="mt-5 text-sm-lo text-fg-muted-lo [text-wrap:pretty]">
          {t('rides.phoneToDriver')}
        </p>
      )}
    </section>
  )
}

function Fact({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div>
      <dt className="text-md text-fg-muted">{label}</dt>
      <dd className="mt-1 text-lg font-bold [text-wrap:pretty]">{value}</dd>
    </div>
  )
}

/** Pregunta en lloc d’informar i diu els punts, perquè algú s’ofereixi. */
function Empty({ points, eventId }: { readonly points: string; readonly eventId: string }) {
  const { t } = useTranslation()
  return (
    <section className="px-[var(--ds-gutter)] pt-9">
      <Nota
        titol={t('rides.emptyTitle')}
        accio={
          <ButtonLink to={`/esdeveniment/${eventId}/cotxes/nou`}>
            {t('rides.offerShort')}
          </ButtonLink>
        }
      >
        <p>{t('rides.emptyLede')}</p>
        {points === '' ? null : <p className="mt-4">{t('rides.emptyFoot', { points })}</p>}
      </Nota>
    </section>
  )
}

/** Si ha fallat, es diu que el seient que tenies continua sent teu. */
function Failed({ error, onRetry }: { readonly error: unknown; readonly onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <Nota
      alerta
      className="mx-[var(--ds-gutter)] mt-9"
      titol={t('rides.failed')}
      accio={
        <div className="flex flex-col gap-4">
          <Button variant="secondary" onClick={onRetry}>
            {t('actions.retry')}
          </Button>
          {env.whatsappUrl === null ? null : (
            <ButtonLink variant="secondary" href={env.whatsappUrl} target="_blank" rel="noreferrer">
              {t('rides.failedGroup')}
            </ButtonLink>
          )}
        </div>
      }
    >
      <p>{t('rides.failedSub')}</p>
      <p className="mt-3">{t(errorKey(error))}</p>
      <p className="mt-3">{t('rides.failedKeep')}</p>
    </Nota>
  )
}

function RidesSkeleton() {
  return (
    <Skeleton className={`pt-4 ${GUTTER}`}>
      <SkeletonBar w="w-[55%]" h="h-[16px]" />
      <SkeletonBar w="w-full" h="h-[110px]" className="mt-8" />
      <SkeletonBar w="w-full" h="h-[54px]" className="mt-8" />
    </Skeleton>
  )
}
