import { fold } from '@/lib/nom'

/**
 * Valida una fila del catàleg d'avisos, igual que `admin_set_avis_tipus`. Llegeix cadenes perquè
 * els punts són negatius i el teclat numèric de l'iPhone no té signe menys.
 */

/** Els límits que posa la CHECK d'`avis_tipus`, i amb ella la RPC. */
export const MAX_RESTA = 500
export const GRAVETAT_MIN = 1
export const GRAVETAT_MAX = 3

export interface CampsTipus {
  readonly gravetat: string
  readonly punts: string
}

export type ProblemaTipus = 'gravetat' | 'punts'

export interface TipusValid {
  readonly gravetat: number
  readonly punts_suggerits: number
}

/** L'enter escrit, o `null`. El buit se separa abans perquè `Number('')` és 0. */
export function enter(text: string): number | null {
  const net = text.trim()
  if (net === '') return null
  const n = Number(net)
  return Number.isInteger(n) ? n : null
}

/** El que s'enviarà, quin camp encara no hi és, o null si encara no hi ha res. */
export function llegeixTipus(camps: CampsTipus): TipusValid | ProblemaTipus | null {
  const gravetat = enter(camps.gravetat)
  const punts = enter(camps.punts)

  if (camps.gravetat.trim() === '' && camps.punts.trim() === '') return null
  if (gravetat === null || gravetat < GRAVETAT_MIN || gravetat > GRAVETAT_MAX) return 'gravetat'
  if (punts === null || punts > 0 || punts < -MAX_RESTA) return 'punts'

  return { gravetat, punts_suggerits: punts }
}

/** Si el que ha tornat `llegeixTipus` es pot enviar. */
export function tipusValid(lectura: ReturnType<typeof llegeixTipus>): lectura is TipusValid {
  return lectura !== null && typeof lectura !== 'string'
}

/** La CHECK d'`avis_tipus` només accepta minúscules i guions baixos, fins a 24. */
export function clauDelNom(nom: string, existents: readonly string[]): string {
  const base =
    fold(nom)
      .replace(/[^a-z]+/g, '_')
      .replace(/^_+/, '')
      .slice(0, 22)
      .replace(/_+$/, '') || 'tipus'
  // Sense xifres: les repetides porten una lletra al darrere.
  for (let i = 0; ; i++) {
    const clau = i === 0 ? base : `${base}_${String.fromCharCode(97 + i)}`
    if (!existents.includes(clau)) return clau
  }
}
