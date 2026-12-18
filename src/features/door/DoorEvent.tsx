import { useTranslation } from 'react-i18next'

import { eventTitle } from '@/features/event/title'
import { formatDateTime } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import type { EventRow } from '@/lib/schema'

/** The route's event stays identifiable when its title wraps or is hidden. */
export function DoorEvent({
  event,
  className = '',
}: {
  readonly event: Pick<EventRow, 'titulo' | 'starts_at'> | null | undefined
  readonly className?: string
}) {
  const { i18n } = useTranslation()
  if (event == null) return null

  return (
    <p className={`min-w-0 text-md font-bold [overflow-wrap:anywhere] ${className}`}>
      {eventTitle(event.titulo)}
      <time dateTime={event.starts_at} className="block text-sm font-semibold text-fg-secondary">
        {formatDateTime(new Date(event.starts_at), toLocale(i18n.resolvedLanguage))}
      </time>
    </p>
  )
}
