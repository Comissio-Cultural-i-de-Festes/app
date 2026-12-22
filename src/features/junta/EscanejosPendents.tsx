import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useQueue } from '@/features/door/useQueue'
import { Notice } from '@/ui/Notice/Notice'

/**
 * El que s'ha escanejat i el servidor encara no sap, dit al rebedor.
 *
 * Fins ara només ho deia la pantalla de l'escàner. Qui la tancava amb dotze
 * escanejos a la cua no tenia cap lloc on veure que hi eren, i qui mirava la
 * llista de fitxats hi trobava dotze persones de menys sense saber per què.
 *
 * Els que demanen que algú els miri porten a l'escàner del seu esdeveniment,
 * que és on hi ha la llista amb noms i el que s'hi pot fer (`HeldScans`).
 */
export function EscanejosPendents() {
  const { t } = useTranslation()
  const { queued, held, online } = useQueue()

  const first = held[0]
  if (queued === 0 && first === undefined) return null

  return (
    <Notice live as="div" className="mx-[var(--ds-gutter)] my-6">
      {queued === 0 ? null : (
        <p className="text-md font-bold text-fg [text-wrap:pretty]">
          {t(online ? 'junta.home.scans.queued' : 'junta.home.scans.offline', { count: queued })}
        </p>
      )}
      {first === undefined ? null : (
        <Link
          to={`/junta/escaner/${first.eventId}`}
          className="inline-flex min-h-[44px] items-center text-md font-bold text-warning no-underline [text-wrap:pretty]"
        >
          {t('junta.home.scans.held', { count: held.length })}
        </Link>
      )}
    </Notice>
  )
}
