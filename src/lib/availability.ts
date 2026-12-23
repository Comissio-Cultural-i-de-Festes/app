import { errorKey } from './errors'

/**
 * Si una consulta té res per ensenyar, i si no, per què. Sense xarxa React Query no falla, pausa; i
 * amb una xarxa que no contesta es queda `fetching` (`stalled`). Un error va abans que les dades de
 * la cau; una pausa només compta si no n'hi ha.
 */

export type Availability = 'ready' | 'loading' | 'offline' | 'stalled' | 'failed'

export interface QueryState {
  readonly data: unknown
  readonly status: 'pending' | 'error' | 'success'
  readonly fetchStatus: 'fetching' | 'paused' | 'idle'
}

/** Esperant una resposta que encara pot arribar: l'únic cas on el rellotge compta. */
export function isWaiting(queries: readonly QueryState[]): boolean {
  return queries.some((q) => q.data === undefined && q.fetchStatus === 'fetching')
}

export function availabilityOf(
  queries: readonly QueryState[],
  stalled: boolean,
  online = true,
): Availability {
  if (queries.some((q) => q.status === 'error')) return 'failed'
  const missing = queries.filter((q) => q.data === undefined)
  if (missing.length === 0) return 'ready'
  if (missing.some((q) => q.fetchStatus === 'paused')) return 'offline'
  // Una app oberta ja sense xarxa no rep l'esdeveniment `offline`: es mira `navigator.onLine`.
  if (!online && isWaiting(missing)) return 'offline'
  if (stalled && isWaiting(missing)) return 'stalled'
  // La consulta desactivada (`idle` sense dades) no espera la xarxa.
  return 'loading'
}

/** La frase per a cada «no hi ha res a ensenyar». */
export function availabilityKey(
  state: Availability,
  error: unknown,
  online = navigator.onLine,
): string {
  if (state === 'stalled') return 'errors.stalled'
  if (state === 'offline') return 'errors.offline'
  return errorKey(error, online)
}
