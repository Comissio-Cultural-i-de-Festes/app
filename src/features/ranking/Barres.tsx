import { useTranslation } from 'react-i18next'

import { INTL_LOCALE, toLocale } from '@/i18n/locales'
import type { Escola } from '@/lib/model'

import type { SchoolRow } from './api'

/**
 * La barra i el número són la mitjana per persona, que és el que ordena
 * (`ranking_escoles_period`).
 */
export function Barres({
  schools,
  mine,
  foot,
}: {
  readonly schools: readonly SchoolRow[]
  readonly mine: Escola | null
  /** La línia de sota de cada una. A la paret no n'hi ha. */
  readonly foot?: (school: SchoolRow) => string
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const top = Math.max(...schools.map((s) => s.punts_per_membre), 1)
  const mitjana = new Intl.NumberFormat(INTL_LOCALE[locale], { maximumFractionDigits: 0 })

  return (
    <ol className="flex flex-col gap-6">
      {schools.map((s) => {
        const meva = s.escola === mine
        const nom = t(`escola.${s.escola satisfies Escola}`)
        return (
          <li key={s.escola}>
            <div className="flex items-baseline justify-between gap-6">
              <span
                className={`min-w-0 text-lg font-bold [text-wrap:balance] ${meva ? 'text-brand-label' : ''}`}
              >
                {meva ? t('paret.yours', { school: nom }) : nom}
              </span>
              <span className="display tabular flex-none text-d-sm">
                {mitjana.format(s.punts_per_membre)}
              </span>
            </div>
            <span
              aria-hidden="true"
              className={`mt-2 block h-[14px] ${meva ? 'bg-brand-cta' : 'bg-fg'}`}
              style={{ width: `${String(Math.max(1, (s.punts_per_membre / top) * 100))}%` }}
            />
            {foot === undefined ? null : (
              <p className="mt-3 text-sm text-fg-muted [text-wrap:pretty]">{foot(s)}</p>
            )}
          </li>
        )
      })}
    </ol>
  )
}
