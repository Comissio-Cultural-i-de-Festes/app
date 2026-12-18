import { useContext } from 'react'
import { useTranslation } from 'react-i18next'

import { eventTitle } from '@/features/event/title'
import { portesRecordades } from '@/features/junta/portesRecordades'
import { UserIdContext } from '@/features/session/context'
import { formatDateTime, formatTime, formatWeekdayLong } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import type { EventRow } from '@/lib/schema'
import { useOnline } from '@/lib/useOnline'

/** The route's event stays identifiable when its title wraps or is hidden. */
export function DoorEvent({
  event,
  eventId,
  className = '',
}: {
  readonly event: Pick<EventRow, 'titulo' | 'starts_at'> | null | undefined
  readonly eventId: string
  readonly className?: string
}) {
  const { t, i18n } = useTranslation()
  const userId = useContext(UserIdContext)
  const online = useOnline()
  const locale = toLocale(i18n.resolvedLanguage)
  // Only reuse the current account's saved identity for this route while offline.
  const saved = event == null && !online && userId !== null ? portesRecordades(userId) : null
  const current = event ?? saved?.portes.find((door) => door.id === eventId)
  if (current == null) return null

  return (
    <p className={`min-w-0 text-md font-bold [overflow-wrap:anywhere] ${className}`}>
      {eventTitle(current.titulo)}
      <time dateTime={current.starts_at} className="block text-sm font-semibold text-fg-secondary">
        {formatDateTime(new Date(current.starts_at), locale)}
      </time>
      {saved === null ? null : (
        <span className="block text-sm text-fg-muted">
          {t('junta.home.recordades.title', {
            hora: formatTime(new Date(saved.desat), locale),
            dia: formatWeekdayLong(new Date(saved.desat), locale),
          })}
        </span>
      )}
    </p>
  )
}
