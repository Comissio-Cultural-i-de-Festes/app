import type { Answer, AttendanceState } from '@/lib/model'

import { esApuntat } from './viatger'

/** El que se'n va amb la resposta nova i no torna encara que la canviïs. */
export type Perdua = 'placa' | 'aprovada' | 'cua' | 'dades' | 'potserDades'

/**
 * Què es perd si ara es contesta `estado`: la plaça (si hi ha cua o ple), el sí de la junta i les
 * dades de viatger (migració 90). `dades` és `null` si no s'ha pogut saber si n'hi ha.
 */
export function perdues(
  mine: AttendanceState | null,
  estado: Answer,
  left: number | null,
  dades: boolean | null,
  decideixLaJunta = false,
): Perdua[] {
  if (estado === 'si' || !esApuntat(mine)) return []
  const out: Perdua[] = []
  if (mine === 'espera') out.push('cua')
  if (mine === 'si' && left === 0) out.push('placa')
  else if (mine === 'si' && decideixLaJunta) out.push('aprovada')
  if (dades !== false) out.push(dades === null ? 'potserDades' : 'dades')
  return out
}
