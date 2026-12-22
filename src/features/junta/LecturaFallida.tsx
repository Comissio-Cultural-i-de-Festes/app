import { useTranslation } from 'react-i18next'

import { errorKey } from '@/lib/errors'
import { Button } from '@/ui/Button/Button'

/** Sense cobertura la consulta no falla, queda en pausa: també compta. */
export function noLlegida(q: {
  readonly data: unknown
  readonly isError: boolean
  readonly isPaused: boolean
}): boolean {
  return q.data === undefined && (q.isError || q.isPaused)
}

export function LecturaFallida({
  query,
  className = 'px-[var(--ds-gutter)] pt-8',
}: {
  readonly query: { readonly error: unknown; readonly refetch: () => unknown }
  readonly className?: string
}) {
  const { t } = useTranslation()
  return (
    <div className={className}>
      <p role="alert" className="text-md font-bold text-error [text-wrap:pretty]">
        {t(errorKey(query.error))}
      </p>
      <Button variant="secondary" size="sm" className="mt-4" onClick={() => void query.refetch()}>
        {t('actions.retry')}
      </Button>
    </div>
  )
}
