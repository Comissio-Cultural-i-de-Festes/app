import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ESTATS, clauEstat } from './estatAvisos'
import { useEstatsAvisos } from './useEstatsAvisos'
import { Chevron } from '@/ui/Chevron/Chevron'
import { ROW } from '@/ui/Row/Row'

/**
 * Quatre xifres, no noms: el detall és a `/junta/socis`. Surten totes juntes o cap, per
 * no dir «0» mentre carrega.
 */
export function AvisosEstatsBlock() {
  const { t } = useTranslation()
  const { perEstat, llest } = useEstatsAvisos()
  if (!llest) return null

  const amb = ESTATS.filter((estat) => perEstat[estat] > 0)
  if (amb.length === 0) {
    return (
      <p className="mt-4 px-[var(--ds-gutter)] text-md text-fg-muted">
        {t('junta.home.estats.cap')}
      </p>
    )
  }

  return (
    <Link
      to="/junta/socis"
      aria-label={t('junta.home.estats.aria')}
      className={`${ROW} mx-[var(--ds-gutter)] mt-3 no-underline`}
    >
      <span className="flex min-w-0 flex-1 flex-wrap gap-x-6 gap-y-2">
        {amb.map((estat) => (
          <span key={estat} className="text-base font-semibold text-fg">
            <span className="tabular display text-d-xs">{perEstat[estat]}</span>{' '}
            {t(clauEstat(estat))}
          </span>
        ))}
      </span>
      <Chevron />
    </Link>
  )
}
