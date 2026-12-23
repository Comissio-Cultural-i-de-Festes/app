import type { EventType } from '@/lib/model'

import { JUNTA_AHEAD_MS, PORTA_TANCA_MS, surtDeLaPorta } from './finestra'

/**
 * Les eines de cada esdeveniment pengen de la seva fitxa, no només de la porta.
 * Una reunió no té porta, ni punts, ni gimcana; un esborrany no té gent.
 */

export type Eina =
  'escaner' | 'alta' | 'quiVe' | 'cotxes' | 'punts' | 'fitxatges' | 'gimcana' | 'validaGimcana'

export interface EinesDe {
  readonly tipo: EventType
  readonly starts_at: string
  readonly ends_at: string | null
  readonly published: boolean
  readonly te_cotxes: boolean
  readonly teGimcana: boolean
}

/**
 * On és l'escàner d'aquest esdeveniment: encara no s'ha obert, és obert, o ja
 * s'ha tancat. S'obre quan entra a la porta i es tanca una setmana després
 * que en surt.
 */
export function estatPorta(
  e: Pick<EinesDe, 'starts_at' | 'ends_at'>,
  now: number = Date.now(),
): 'aviat' | 'oberta' | 'tancada' {
  if (Date.parse(e.starts_at) > now + JUNTA_AHEAD_MS) return 'aviat'
  return surtDeLaPorta(e) + PORTA_TANCA_MS >= now ? 'oberta' : 'tancada'
}

export function einesDe(e: EinesDe, now: number = Date.now()): readonly Eina[] {
  if (e.tipo === 'reunio') return e.published ? ['quiVe', 'fitxatges'] : ['fitxatges']

  const porta = estatPorta(e, now)
  const out: Eina[] = []
  if (e.published && porta === 'oberta') out.push('escaner', 'alta')
  if (e.published) out.push('quiVe')
  if (e.published && e.te_cotxes) out.push('cotxes')
  // Abans que s'obri la porta no hi ha ningú a qui donar-ne.
  if (e.published && porta !== 'aviat') out.push('punts')
  out.push('fitxatges', 'gimcana')
  if (e.published && e.teGimcana) out.push('validaGimcana')
  return out
}

export function rutaDe(eina: Eina, eventId: string): string {
  switch (eina) {
    case 'escaner':
      return `/junta/escaner/${eventId}`
    case 'alta':
      return `/junta/alta/${eventId}`
    case 'punts':
      return `/junta/punts/${eventId}`
    case 'quiVe':
      return `/junta/pagaments/${eventId}`
    case 'cotxes':
      return `/esdeveniment/${eventId}/cotxes`
    case 'fitxatges':
      return `/junta/esdeveniment/${eventId}/fitxatges`
    case 'gimcana':
      return `/junta/esdeveniment/${eventId}/gimcana`
    case 'validaGimcana':
      return `/junta/gimcana/${eventId}`
  }
}
