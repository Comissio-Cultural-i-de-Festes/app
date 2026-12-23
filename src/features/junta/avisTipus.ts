import type { AvisTipus } from './avisosApi'

/**
 * El nom d'un tipus d'avís: la traducció, si no l'etiqueta que hi ha posat la junta, i si no la
 * clau.
 */
/**
 * Les claus van escrites senceres: `tests/i18n-unused.test.ts` no troba una clau muntada amb una
 * plantilla fora d'un `t()`. Una gravetat desconeguda torna `null`.
 */
const CLAUS_GRAVETAT: Readonly<Record<number, string>> = {
  1: 'avisos.gravetat.1',
  2: 'avisos.gravetat.2',
  3: 'avisos.gravetat.3',
}

export function clauGravetat(gravetat: number): string | null {
  return CLAUS_GRAVETAT[Math.trunc(gravetat)] ?? null
}

/** Què es fa segons la gravetat, el que acorda la normativa. */
const CLAUS_QUE_FER: Readonly<Record<number, string>> = {
  1: 'avisos.queFer.gravetat.1',
  2: 'avisos.queFer.gravetat.2',
  3: 'avisos.queFer.gravetat.3',
}

export function clauQueFer(gravetat: number): string | null {
  return CLAUS_QUE_FER[Math.trunc(gravetat)] ?? null
}

export function nomDelTipus(row: AvisTipus, traduit: string): string {
  const net = traduit.trim()
  // La clau crua també vol dir que no hi ha traducció (`returnEmptyString: false`).
  if (net !== '' && net !== `avisos.tipus.${row.clau}`) return net
  const etiqueta = row.etiqueta?.trim() ?? ''
  if (etiqueta !== '') return etiqueta
  return row.clau
}
