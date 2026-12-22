import { useTranslation } from 'react-i18next'

import { useCheckinPending } from './useCheckinPending'

/** Perquè la cua es vegi fora del bloc de fitxatge. Amb la cua buida no surt. */

export function PendingLine({ className = '' }: { readonly className?: string }) {
  const { t } = useTranslation()
  const { queued, online } = useCheckinPending()

  if (queued === 0) return null

  return (
    // Sense `role="status"`: ja hi és en carregar, i sense cobertura ja parla el rètol
    // de sobre.
    <p
      className={
        'flex items-center gap-3 text-sm font-bold text-[var(--ds-warning-deep)] ' + className
      }
    >
      {online
        ? t('checkin.pending', { count: queued })
        : t('checkin.pendingOffline', { count: queued })}
    </p>
  )
}
