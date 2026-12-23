import { useTranslation } from 'react-i18next'

import { ESTAT_AVIS_PRESENTATION, toneVar } from '@/design/states'

import { type EstatAvis, clauEstat } from './estatAvisos'

/**
 * El color surt de `design/states.ts`, que `states.test.ts` vigila: no posis classes de color aquí.
 * El nom va sempre escrit, perquè s'entengui sense color.
 */
export function EstatXip({ estat }: { readonly estat: EstatAvis }) {
  const { t } = useTranslation()
  const { tone, filled } = ESTAT_AVIS_PRESENTATION[estat]
  const color = toneVar(tone)

  return (
    <span
      className="eyebrow inline-flex flex-none items-center border-[1.5px] px-3 py-[2px] [text-wrap:balance]"
      style={
        filled
          ? { borderColor: color, backgroundColor: color, color: 'var(--ds-on-state)' }
          : { borderColor: color, color }
      }
    >
      {t(clauEstat(estat))}
    </span>
  )
}
