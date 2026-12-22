import { useTranslation } from 'react-i18next'

import { toneVar } from '@/design/states'

import type { DoorOutcome } from './api'
import { shownOf, statusWords } from './verdict'

/**
 * El que ha dit un escaneig anterior, i el «Desfés» que ha fallat quan la
 * targeta ja era d'un altre.
 *
 * Una línia del color del veredicte, per sobre de la targeta i més petita que
 * ella, perquè la mirada encara trobi la persona de davant. No es desfà: el botó
 * de la targeta és per a la targeta, i el que demana aquesta línia és que algú
 * passi, no un toc.
 *
 * La regió viva hi és sempre: una que neix amb el text a dins no sempre es diu.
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
