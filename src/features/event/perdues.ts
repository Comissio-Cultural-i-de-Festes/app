import type { Answer, AttendanceState } from '@/lib/model'

import { esApuntat } from './viatger'

/** El que se'n va amb la resposta nova i no torna encara que la canviïs. */
export type Perdua = 'placa' | 'dades' | 'potserDades'

/**
 * Què es perd si ara es contesta `estado`.
 *
 * Amb el pla ple, la plaça que deixes la pot agafar qualsevol. I la base esborra les
 * dades de viatger de qui deixa d'estar apuntat (migració 90). `dades` és `null` quan no
 * s'ha pogut saber si n'hi ha.
 */
export function perdues(
  mine: AttendanceState | null,
  estado: Answer,
  left: number | null,
  dades: boolean | null,
): Perdua[] {
  if (estado === 'si' || !esApuntat(mine)) return []
  const out: Perdua[] = []
  if (mine === 'si' && left === 0) out.push('placa')
  if (dades !== false) out.push(dades === null ? 'potserDades' : 'dades')
  return out
}
