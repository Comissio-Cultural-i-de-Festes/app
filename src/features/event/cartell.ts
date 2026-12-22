import { INTL_LOCALE, type Locale } from '@/i18n/locales'
import { APP_TIME_ZONE } from '@/i18n/format'
import type { AttendanceState } from '@/lib/model'

/**
 * El que un pla porta imprès, tret de les seves dades.
 *
 * Funcions i no components: la paret, la fitxa, el cartell que vola de l'una a
 * l'altra i la vista prèvia de la junta han de dir exactament el mateix, i
 * l'última no té ni resposta ni places.
 */

/** «dj 24 des»: curt, sense punts, com s'escriu en un cartell. */
export function diaDeCartell(d: Date, locale: Locale): string {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(INTL_LOCALE[locale], { timeZone: APP_TIME_ZONE, ...options })
      .format(d)
      .replace(/\.$/, '')
  return `${part({ weekday: 'short' })} ${part({ day: 'numeric' })} ${part({ month: 'short' })}`
}

export type Segell = 'aqui' | 'hiVas' | 'potser' | 'cua' | 'demanada' | 'ple'

/**
 * Què hi ha estampat, si hi ha alguna cosa.
 *
 * La teva resposta abans que l'estat del pla: qui ja hi va no ha de llegir «ple»
 * al seu cartell. I el «no» no s'estampa. És una resposta, i la fitxa la diu, però
 * passejar-la per la paret cada cop que s'obre l'app seria retreure-la.
 */
export function segellDe(mine: AttendanceState | null, left: number | null): Segell | null {
  if (mine === 'asistio') return 'aqui'
  if (mine === 'si') return 'hiVas'
  if (mine === 'potser') return 'potser'
  if (mine === 'espera') return 'cua'
  if (mine === 'sollicitat') return 'demanada'
  return left === 0 ? 'ple' : null
}
