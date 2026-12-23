import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useContext, useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'

import { eventKeys, fetchEvent } from '@/features/event/api'
import { eventTitle } from '@/features/event/title'
import { portesRecordades } from '@/features/junta/portesRecordades'
import { UserIdContext } from '@/features/session/context'
import { formatDateTime, formatTime, formatWeekdayLong } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { isPermanent } from '@/lib/db'
import type { EventRow } from '@/lib/schema'
import { useStalled } from '@/lib/useAvailability'
import { useOnline } from '@/lib/useOnline'
import { useNit } from '@/ui/nit'

export interface DoorIdentity extends Pick<EventRow, 'titulo' | 'starts_at'> {
  readonly savedAt: number | null
  readonly priceCents: number | null
}

/**
 * Menys que els 10 s de la resta: a la porta hi ha cua i amb les dades desades ja es
 * pot escanejar.
 */
export const DOOR_PATIENCE_MS = 4_000

/**
 * Un refresc fallit no tanca la porta: l'escàner funciona sense xarxa. La còpia desada
 * també val si la consulta triga; no si el servidor diu que no.
 */
export function DoorSession({
  clar = false,
  ...props
}: SessionProps & {
  /** Segueix el tema triat; sense, la pantalla és fosca. */
  readonly clar?: boolean
}) {
  return (
    <>
      {clar ? null : <Fosc />}
      <Session {...props} />
    </>
  )
}

interface SessionProps {
  readonly id: string
  readonly backTo: string
  readonly children: (identity: DoorIdentity) => ReactNode
}

function Fosc() {
  useNit()
  return null
}

function Session({ id, backTo, children }: SessionProps) {
  const { t } = useTranslation()
  const userId = useContext(UserIdContext)
  const online = useOnline()
  const query = useQuery({
    queryKey: eventKeys.one(id),
    queryFn: () => fetchEvent(id),
    enabled: id !== '',
  })
  const live = query.data
  const [opened, setOpened] = useState('')
  const slow = useStalled(
    live === undefined && query.fetchStatus === 'fetching',
    0,
    DOOR_PATIENCE_MS,
  )
  if (live != null) {
    return children({ ...live, priceCents: live.precio_cents, savedAt: null })
  }

  // La porta desada és d'aquest compte i ruta. Un cop oberta només la tanca una
  // resposta, perquè la càmera no s'apagui en reintentar.
  const refused = query.isError && isPermanent(query.error)
  const unanswered =
    live === undefined && !refused && (!online || slow || query.isError || opened === id)
  const saved = unanswered && userId !== null ? portesRecordades(userId) : null
  const door = saved?.portes.find((entry) => entry.id === id)
  if (saved != null && door != null) {
    if (opened !== id) setOpened(id)
    return children({ ...door, priceCents: null, savedAt: saved.desat })
  }

  const loading = online && id !== '' && query.isFetching
  return (
    <main className="space-y-6 p-10 pt-[max(20px,var(--ds-safe-top))]">
      <Link to={backTo} className="inline-flex min-h-[44px] items-center text-brand-label">
        {t('actions.back')}
      </Link>
      <p role={loading ? 'status' : 'alert'} className={loading ? 'text-fg-muted' : 'text-error'}>
        {t(loading ? 'door.eventLoading' : online ? 'door.eventUnavailable' : 'door.eventNotSaved')}
      </p>
      {online && !loading && id !== '' ? (
        <button
          type="button"
          className="min-h-[44px] text-brand-label"
          onClick={() => void query.refetch()}
        >
          {t('actions.retry')}
        </button>
      ) : null}
    </main>
  )
}

/** Manté la ruta identificable quan el títol es trenca o s'amaga. */
export function DoorEvent({
  identity,
  compacte = false,
}: {
  readonly identity: DoorIdentity
  /** El nom i la data en una sola línia, tallada si no hi cap. */
  readonly compacte?: boolean
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  return (
    <p
      className={'min-w-0 font-bold ' + (compacte ? 'text-sm' : 'text-md [overflow-wrap:anywhere]')}
    >
      <span className={compacte ? 'block truncate' : ''}>{eventTitle(identity.titulo)}</span>
      <time dateTime={identity.starts_at} className="block text-sm font-semibold text-fg-secondary">
        {formatDateTime(new Date(identity.starts_at), locale)}
      </time>
      {identity.savedAt === null ? null : (
        <span className="block text-sm text-fg-muted">
          {t('junta.home.recordades.title', {
            hora: formatTime(new Date(identity.savedAt), locale),
            dia: formatWeekdayLong(new Date(identity.savedAt), locale),
          })}
        </span>
      )}
    </p>
  )
}
