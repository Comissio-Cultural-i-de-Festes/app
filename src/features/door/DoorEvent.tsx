import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useContext } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'

import { eventKeys, fetchEvent } from '@/features/event/api'
import { eventTitle } from '@/features/event/title'
import { portesRecordades } from '@/features/junta/portesRecordades'
import { UserIdContext } from '@/features/session/context'
import { formatDateTime, formatTime, formatWeekdayLong } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import type { EventRow } from '@/lib/schema'
import { useOnline } from '@/lib/useOnline'

export interface DoorIdentity extends Pick<EventRow, 'titulo' | 'starts_at'> {
  readonly savedAt: number | null
  readonly priceCents: number | null
}

/** Mount operational controls only after the current route has a known identity. */
export function DoorSession({
  id,
  backTo,
  children,
}: {
  readonly id: string
  readonly backTo: string
  readonly children: (identity: DoorIdentity) => ReactNode
}) {
  const { t } = useTranslation()
  const userId = useContext(UserIdContext)
  const online = useOnline()
  const query = useQuery({
    queryKey: eventKeys.one(id),
    queryFn: () => fetchEvent(id),
    enabled: id !== '',
  })
  const live = query.data
  if (live != null && (!online || !query.isError)) {
    return children({ ...live, priceCents: live.precio_cents, savedAt: null })
  }

  // A remembered door belongs to this account and route, and is only usable offline.
  const saved = !online && userId !== null ? portesRecordades(userId) : null
  const door = saved?.portes.find((entry) => entry.id === id)
  if (saved != null && door != null) {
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

/** Keep the route identifiable when the title wraps or is hidden. */
export function DoorEvent({
  identity,
  compact = false,
}: {
  readonly identity: DoorIdentity
  readonly compact?: boolean
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  return (
    <p className="min-w-0 text-md font-bold [overflow-wrap:anywhere]">
      <span
        className={
          compact
            ? 'block [@media(max-height:360px)]:max-h-[12dvh] [@media(max-height:360px)]:overflow-y-auto'
            : undefined
        }
      >
        {eventTitle(identity.titulo)}
      </span>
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
