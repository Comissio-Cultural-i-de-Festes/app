import { useTranslation } from 'react-i18next'

import { useComeback } from './useComeback'

/** Recorda la millor ratxa a l'Inici a qui s'ha despenjat. Amb `millor` a zero no diu res. */
export function ComebackLine() {
  const { t } = useTranslation()
  const { best } = useComeback()
  if (best === null) return null

  return (
    <p className="mt-4 text-md-lo text-fg-muted [text-wrap:pretty]">
      {t('home.rank.comeback', { best })}
    </p>
  )
}
