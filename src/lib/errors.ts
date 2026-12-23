import { DbError } from './db'
import { NotSaved } from './queue'
import { UnreadableImage } from './storage'

/**
 * Molts refusos comparteixen 22023: la migració 81 els posa un token al HINT. No es
 * mira el missatge.
 */
const HINTS: Readonly<Record<string, string>> = {
  // Migració 95: la foto d'una prova té un camí que no toca o no és al bucket. Cal tornar-la a
  // triar.
  prova_foto: 'errors.provaFoto',
  avis_sostre: 'errors.avisSostre',
  avis_fora_del_curs: 'errors.avisForaDelCurs',
  // Migració 93, sobre avisos.
  avis_propi: 'errors.avisPropi',
  avis_validacio_propia: 'errors.avisValidacioPropia',
  avis_ja_resolt: 'errors.avisJaResolt',
  avis_proposat: 'errors.avisProposat',
  // Migració 102.
  punts_propis: 'errors.puntsPropis',
  idea_propia: 'errors.ideaPropia',
  activitat_acabada: 'errors.activitatAcabada',
  // El disparador de viatgers (migració 90) diu el camp i no el valor, perquè no vagi als logs.
  viatger_invalid: 'errors.viatgerInvalid',
}

export function errorKey(error: unknown, online = navigator.onLine): string {
  // Abans que l'offline: un fitxer il·legible no té res a veure amb la xarxa.
  if (error instanceof UnreadableImage) return 'errors.notAnImage'
  // També abans: cal saber que no s'enviarà sol.
  if (error instanceof NotSaved) return 'errors.notSaved'

  if (!online) return 'errors.offline'

  if (error instanceof DbError) {
    // El HINT és més precís que el codi.
    const named = HINTS[error.hint]
    if (named !== undefined) return named
    // 42501: una política ha dit que no.
    if (error.code === '42501') return 'errors.forbidden'
    // Privilegis, entrada no vàlida o restricció: un soci no hi pot fer res.
    if (/^(?:42|22|23)/.test(error.code)) return 'errors.generic'
    // P0002: les RPC el llancen quan la cosa no existeix.
    if (error.code === 'P0002') return 'errors.notFound'
    if (error.code === 'P0001') return 'errors.forbidden'
    // 55000: el generador d'invitacions no ha trobat codi lliure; a la segona sol sortir.
    if (error.code === '55000') return 'errors.generic'
    if (error.code === 'PGRST116') return 'errors.notFound'
    if (error.code === 'PGRST202' || error.code === 'PGRST203') return 'errors.behindServer'
    if (error.code.startsWith('PGRST')) return 'errors.generic'
    if (error.code === '429') return 'errors.rateLimited'
    // Sense codi, la petició no ha arribat o ha contestat la passarel·la.
    if (error.code !== '') return 'errors.generic'
  }

  return 'errors.network'
}
