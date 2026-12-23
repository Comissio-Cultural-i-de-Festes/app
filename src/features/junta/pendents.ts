import { looksLikePhone } from '@/features/onboarding/api'

import { llegeixAvis, llegeixMesura } from './avis'

/**
 * Valida un avís pendent i en diu l'estat. Tipus, punts i nota van per `llegeixAvis`; el telèfon,
 * amb la mateixa regla que l'onboarding.
 */

export const MAX_NOM = 80

export interface CampsPendent {
  readonly nom: string
  readonly telefon: string
  /** `YYYY-MM-DD`, el que dona un `<input type="date">`. */
  readonly dia: string
  readonly tipus: string
  readonly punts: string
  readonly nota: string
  readonly mesura: string
}

export type ProblemaPendent = 'nom' | 'telefon' | 'dia' | 'tipus' | 'punts' | 'nota' | 'mesura'

export interface PendentValid {
  readonly nom: string
  readonly telefon: string
  readonly dia: string
  readonly tipus: string
  readonly punts: number
  readonly nota: string
  readonly mesura: string | null
}

/** `avui` ve de fora perquè depèn de la zona de l'associació. */
export function llegeixPendent(
  camps: CampsPendent,
  avui: string,
): PendentValid | ProblemaPendent | null {
  const nom = camps.nom.trim()
  const telefon = camps.telefon.trim()
  const dia = camps.dia.trim()

  if (nom === '') return null
  if (nom.length > MAX_NOM) return 'nom'
  if (telefon === '') return null
  if (!looksLikePhone(telefon)) return 'telefon'
  if (dia === '') return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || dia > avui) return 'dia'

  const avis = llegeixAvis({ tipus: camps.tipus, punts: camps.punts, nota: camps.nota })
  if (avis === null || typeof avis === 'string') return avis

  const mesura = llegeixMesura(camps.mesura)
  if (mesura === 'massa') return 'mesura'

  return { nom, telefon, dia, ...avis, mesura: mesura.mesura }
}

export function pendentValid(lectura: ReturnType<typeof llegeixPendent>): lectura is PendentValid {
  return lectura !== null && typeof lectura !== 'string'
}

export type EstatPendent = 'sense_enllacar' | 'ambigu' | 'bloquejat' | 'enllacat' | 'retirat'

/**
 * L'estat d'un pendent. Si està enllaçat, el motiu no compta. `bloquejat` és qualsevol motiu que no
 * sigui l'ambigüitat.
 */
export function estatDelPendent(row: {
  readonly enllacat_at: string | null
  readonly retirat_at: string | null
  readonly motiu: string | null
}): EstatPendent {
  if (row.retirat_at !== null) return 'retirat'
  if (row.enllacat_at !== null) return 'enllacat'
  if (row.motiu === 'ambigu') return 'ambigu'
  if (row.motiu !== null) return 'bloquejat'
  return 'sense_enllacar'
}

/** Els que demanen que algú hi faci alguna cosa: el número del rebedor. */
export function demanenFeina(estat: EstatPendent): boolean {
  return estat === 'ambigu' || estat === 'bloquejat'
}
