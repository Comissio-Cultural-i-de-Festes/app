import { useTranslation } from 'react-i18next'

import { clauGravetat, clauQueFer } from './avisTipus'
import { Field } from './formBits'

/**
 * La gravetat d'un avís, per als formularis de soci i de pendent. L'estat i la precàrrega els porta
 * qui el fa servir.
 */
export function GravetatTria({
  suggerida,
  triada,
  onTria,
}: {
  readonly suggerida: number
  readonly triada: number | null
  readonly onTria: (gravetat: number) => void
}) {
  const { t } = useTranslation()

  // Una gravetat fora de l'1-3 no hauria d'existir —el CHECK la fita— però si
  // hi arriba, el número pelat diu la veritat i una cadena buida no.
  const nom = (n: number): string => {
    const clau = clauGravetat(n)
    return clau === null ? String(n) : t(clau)
  }
  const queFer = triada === null ? null : clauQueFer(triada)

  return (
    <Field
      label={t('junta.soci.avis.gravetat')}
      hint={t('junta.soci.avis.gravetatHint', { gravetat: nom(suggerida) })}
    >
      <div className="mt-4 flex gap-4">
        {[1, 2, 3].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={triada === n}
            onClick={() => {
              onTria(n)
            }}
            className={
              'flex min-h-[46px] flex-1 items-center justify-center px-3 text-md font-bold [text-wrap:balance] ' +
              (triada === n
                ? 'bg-brand-cta text-on-brand'
                : 'border-[1.5px] border-[var(--ds-border-input)] bg-surface-1 text-fg-secondary')
            }
          >
            {nom(n)}
          </button>
        ))}
      </div>
      {queFer === null ? null : (
        <p className="mt-4 text-sm text-fg-secondary [text-wrap:pretty]">{t(queFer)}</p>
      )}
    </Field>
  )
}
