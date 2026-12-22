import type { UseQueryResult } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

/**
 * La llista que no ha arribat, amb el botó de tornar-la a demanar.
 *
 * Si n'hi ha una d'abans, la pantalla la deixa a sota: els noms continuen servint
 * per fitxar, i el que hi pot faltar és l'última persona que ha entrat.
 */
export function RosterNotice({
  roster,
  messageKey,
  onRetry,
}: {
  readonly roster: UseQueryResult
  readonly messageKey: string
  readonly onRetry: () => void
}) {
  const { t } = useTranslation()
  const old = roster.data !== undefined
  return (
    <div className="flex flex-wrap items-center gap-x-6 px-[var(--ds-gutter)] pt-6 pb-2">
      <p
        role="alert"
        className={`text-md font-bold [text-wrap:pretty] ${old ? 'text-warning' : 'text-error'}`}
      >
        {t(old ? 'door.rosterOld' : messageKey)}
      </p>
      <button
        type="button"
        disabled={roster.isFetching}
        onClick={onRetry}
        className="min-h-[44px] text-md font-bold underline decoration-2 underline-offset-4 disabled:opacity-50"
      >
        {t('actions.retry')}
      </button>
    </div>
  )
}
