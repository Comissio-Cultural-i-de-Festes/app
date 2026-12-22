import { useCallback, useState } from 'react'

import { errorKey } from '@/lib/errors'

import { type DoorOutcome, MaybeSent, undo, undoTargetOf } from './api'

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
  /**
   * Un «Desfés» que ha fallat quan la targeta ja era d'un altre: el nom de qui
   * continua fitxat, o null si no se sap.
   */
  readonly stray: { readonly nombre: string | null } | null
}

interface Record_ {
  readonly state: UndoState
  readonly error: unknown
  readonly nombre: string | null
}

export function useUndo(
  outcome: DoorOutcome | null,
  onUndone: () => void,
  nombre: string | null = null,
): Undo {
  // Per petició i no per objecte: la resposta d'un escaneig desat canvia
  // l'objecte, i el que s'ha desfet ha de continuar desfet.
  const [records, setRecords] = useState<ReadonlyMap<string, Record_>>(() => new Map())
  const request = outcome?.request.clientRequestId

  const run = useCallback(() => {
    if (outcome === null) return
    const target = undoTargetOf(outcome)
    if (target === null) return

    const id = outcome.request.clientRequestId
    const who = (outcome.kind === 'sent' ? outcome.result.nombre : null) ?? nombre
    const note = (record: Record_ | null) => {
      setRecords((previous) => {
        const next = new Map(previous)
        if (record === null) next.delete(id)
        else next.set(id, record)
        return next
      })
    }
    setRecords(
      (previous) =>
        new Map([
          ...[...previous].filter(([, record]) => record.state !== 'failed'),
          [id, { state: 'busy', error: null, nombre: who }],
        ]),
    )
    void undo(target)
      .then((done) => {
        if (done === 'nothing') {
          note(null)
          return
        }
        // «descartat» i «desfet» no són la mateixa frase. Una diu que el fitxar mai
        // no va passar; l'altra, que va passar i que s'ha revertit. A una porta
        // això porta a llocs diferents.
        const dropped = target.kind === 'queued' && done !== 'undone'
        note({ state: dropped ? 'dropped' : 'undone', error: null, nombre: who })
        onUndone()
      })
      .catch((error: unknown) => {
        note({ state: 'failed', error, nombre: who })
      })
  }, [outcome, onUndone, nombre])

  const mine = request === undefined ? undefined : records.get(request)
  const state = mine?.state ?? 'idle'
  const undoable = outcome !== null && undoTargetOf(outcome) !== null
  const other = [...records].find(([id, record]) => id !== request && record.state === 'failed')

  return {
    state,
    // Encara hi és mentre treballa, perquè el botó digui «desfent» en lloc de
    // desaparèixer sota el polze que acaba de prémer. Desapareix quan acaba,
    // perquè ja no queda res per desfer.
    run: undoable && state !== 'undone' && state !== 'dropped' ? run : null,
    error: mine?.error ?? null,
    stray: other === undefined ? null : { nombre: other[1].nombre },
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
  if (state === 'failed') {
    if (error instanceof MaybeSent) return 'door.undoMaybeSent'
    return navigator.onLine ? 'door.undoFailed' : errorKey(error)
  }
  return null
}
