/**
 * Valida un ajust manual abans d'enviar-lo, igual que `award_points` (migracions 15 i 72): punts
 * diferents de zero i nota. La nota es retalla amb `notaNeta`, com a la base (migració 77).
 */

import { notaNeta } from './notaNeta'

/** El sostre per crida que posa `award_points` des de la migració 15. */
export const MAX_AJUST = 500

export interface CampsAjust {
  readonly punts: string
  readonly nota: string
}

export type ProblemaAjust = 'punts' | 'nota'

export interface AjustValid {
  readonly punts: number
  readonly nota: string
}

/** Torna l'ajust, el camp que falla, o `null` si encara hi ha camps buits. */
export function llegeixAjust(camps: CampsAjust): AjustValid | ProblemaAjust | null {
  const punts = Number(camps.punts.trim())
  const nota = notaNeta(camps.nota)

  if (camps.punts.trim() === '') return nota === '' ? null : 'punts'
  if (!Number.isInteger(punts) || punts === 0 || Math.abs(punts) > MAX_AJUST) return 'punts'
  if (nota === '') return 'nota'

  return { punts, nota }
}

/** Si el que ha tornat `llegeixAjust` es pot enviar. */
export function esValid(lectura: ReturnType<typeof llegeixAjust>): lectura is AjustValid {
  return lectura !== null && typeof lectura !== 'string'
}
