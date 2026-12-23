/**
 * Valida un avís abans d'enviar-lo. `avisa()` ho torna a mirar i, a més, comprova el sostre de
 * punts del curs i que la persona sigui sòcia. Zero punts val: es pot avisar sense tocar el
 * rànquing.
 */

/** El sostre per crida que posa `avisa()`, el mateix que `award_points`. */
export const MAX_RESTA = 500

export interface CampsAvis {
  readonly tipus: string
  readonly punts: string
  readonly nota: string
}

export type ProblemaAvis = 'tipus' | 'punts' | 'nota'

export interface AvisValid {
  readonly tipus: string
  readonly punts: number
  readonly nota: string
}

/** Torna l'avís, el primer camp que falla (en l'ordre de la pantalla), o `null` si en falten. */
export function llegeixAvis(camps: CampsAvis): AvisValid | ProblemaAvis | null {
  const tipus = camps.tipus.trim()
  const nota = camps.nota.trim()
  const escrit = camps.punts.trim()

  if (tipus === '') return null
  if (escrit === '') return nota === '' ? null : 'punts'

  const punts = Number(escrit)
  if (!Number.isInteger(punts) || punts > 0 || punts < -MAX_RESTA) return 'punts'
  if (nota === '') return 'nota'

  return { tipus, punts, nota }
}

/** Si el que ha tornat `llegeixAvis` es pot enviar. */
export function avisValid(lectura: ReturnType<typeof llegeixAvis>): lectura is AvisValid {
  return lectura !== null && typeof lectura !== 'string'
}

/** Fins on arriba una mesura presa: el mateix que el CHECK d'`avisos`. */
export const MAX_MESURA = 500

/** La mesura és opcional: en blanc vol dir «cap». Torna el text net o `'massa'`. */
export function llegeixMesura(mesura: string): { readonly mesura: string | null } | 'massa' {
  const net = mesura.trim()
  if (net === '') return { mesura: null }
  return net.length > MAX_MESURA ? 'massa' : { mesura: net }
}

/** La nota de retirada: `retira_avis()` refusa un blanc amb 22023. */
export function notaValida(nota: string): boolean {
  const net = nota.trim()
  return net !== '' && net.length <= 500
}
