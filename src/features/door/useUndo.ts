import { useCallback, useState } from 'react'

import { errorKey } from '@/lib/errors'

import { type DoorOutcome, undo, undoTargetOf } from './api'

/**
 * Desfer l'últim, en qualsevol de les dues pantalles de la porta.
 *
 * L'estat queda lligat al resultat al qual pertany, en lloc de netejar-se a
 * mà, perquè el reinici que importa és el que ningú no recorda d'escriure: una
 * segona persona que entra mentre «fet enrere» encara és a la pantalla, que
 * semblaria una afirmació sobre la nova.
 */
export type UndoState =
  | 'idle'
  | 'busy'
  /** Ja no és al servidor. */
  | 'undone'
  /** Només es va treure una entrada de la cua; el servidor no n'havia rebut res. */
  | 'dropped'
  | 'failed'

export interface Undo {
  readonly state: UndoState
  /** Null quan aquest resultat no té res que pugui desfer. */
  readonly run: (() => void) | null
  readonly error: unknown
}

interface Record_ {
  readonly of: DoorOutcome
  readonly state: UndoState
  readonly error: unknown
}

export function useUndo(outcome: DoorOutcome | null, onUndone: () => void): Undo {
  const [record, setRecord] = useState<Record_ | null>(null)

  const run = useCallback(() => {
    if (outcome === null) return
    const target = undoTargetOf(outcome)
    if (target === null) return

    setRecord({ of: outcome, state: 'busy', error: null })
    void undo(target)
      .then(() => {
        // «descartat» i «desfet» no són la mateixa frase. Una diu que el fitxar mai
        // no va passar; l'altra, que va passar i que s'ha revertit. A una porta
        // això porta a llocs diferents.
        setRecord({
          of: outcome,
          state: target.kind === 'queued' ? 'dropped' : 'undone',
          error: null,
        })
        onUndone()
      })
      .catch((error: unknown) => {
        setRecord({ of: outcome, state: 'failed', error })
      })
  }, [outcome, onUndone])

  const mine = record !== null && record.of === outcome ? record : null
  const state = mine?.state ?? 'idle'
  const undoable = outcome !== null && undoTargetOf(outcome) !== null

  return {
    state,
    // Encara hi és mentre treballa, perquè el botó digui «desfent» en lloc de
    // desaparèixer sota el polze que acaba de prémer. Desapareix quan acaba,
    // perquè ja no queda res per desfer.
    run: undoable && state !== 'undone' && state !== 'dropped' ? run : null,
    error: mine?.error ?? null,
  }
}

/**
 * La línia sota el veredicte un cop algú ha premut desfer.
 *
 * Compartida per les dues pantalles de la porta perquè la distinció que fa és
 * la mateixa a les dues i és fàcil de perdre: estar sense xarxa no és «no ha
 * funcionat», és «no ho hem pogut preguntar», i només un dels dos val la pena
 * tornar a provar en cinc segons.
 */
export function undoNoteKey(state: UndoState, error: unknown): string | null {
  if (state === 'undone') return 'door.undone'
  if (state === 'dropped') return 'door.undoneQueued'
  if (state === 'failed') return navigator.onLine ? 'door.undoFailed' : errorKey(error)
  return null
}
