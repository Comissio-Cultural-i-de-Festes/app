import { useTranslation } from 'react-i18next'

import { toneVar } from '@/design/states'

import type { DoorOutcome } from './api'
import { shownOf, statusWords } from './verdict'

/**
 * Resposta d'un escaneig anterior, fora de la targeta actual. La regió viva és sempre
 * muntada perquè s'anunciï.
 */
export function DisplacedLine({
  outcome,
  stray,
  priceCents,
  waitlisted,
}: {
  readonly waitlisted: ReadonlySet<string>
  readonly outcome: DoorOutcome | null
  readonly stray: { readonly nombre: string | null } | null
  readonly priceCents: number | null
}) {
  const { t } = useTranslation()

  return (
    <div aria-live="polite" className="flex-none">
      {stray === null ? null : (
        <p className="bg-surface-2 px-[var(--ds-gutter)] py-5 text-base font-bold text-warning [text-wrap:pretty]">
          {t('door.undoFailedLate', { nombre: stray.nombre ?? t('door.unknownPerson') })}
        </p>
      )}
      {outcome === null ? null : (
        <Line outcome={outcome} priceCents={priceCents} waitlisted={waitlisted} />
      )}
    </div>
  )
}

function Line({
  outcome,
  priceCents,
  waitlisted,
}: {
  readonly outcome: DoorOutcome
  readonly priceCents: number | null
  readonly waitlisted: ReadonlySet<string>
}) {
  const { t } = useTranslation()
  const shown = shownOf(outcome, waitlisted)
  const result = outcome.kind === 'sent' ? outcome.result : null
  const nombre = result?.nombre
  const verdict = t(statusWords(shown, result, priceCents).headlineKey, {
    nombre: nombre ?? t('door.unknownPerson'),
  })

  return (
    <p
      key={outcome.request.clientRequestId}
      style={{ color: toneVar(shown.tone) }}
      className="bg-surface-2 px-[var(--ds-gutter)] py-5 text-base font-bold [text-wrap:pretty]"
    >
      {nombre === undefined
        ? t('door.displacedUnknown', { verdict })
        : t('door.displaced', { nombre, verdict })}
    </p>
  )
}
