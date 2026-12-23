import { useTranslation } from 'react-i18next'

import { INPUT } from './formBits'

/** El cercador per nom de les llistes llargues. Es filtra amb `matchesName`. */
export function CercaNom({
  value,
  onChange,
}: {
  readonly value: string
  readonly onChange: (value: string) => void
}) {
  const { t } = useTranslation()
  return (
    <input
      type="search"
      enterKeyHint="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={t('junta.members.search')}
      placeholder={t('junta.members.search')}
      autoComplete="off"
      autoCapitalize="off"
      spellCheck={false}
      className={INPUT}
    />
  )
}
