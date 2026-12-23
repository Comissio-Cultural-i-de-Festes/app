import { INTL_LOCALE, type Locale } from '@/i18n/locales'
import { APP_TIME_ZONE } from '@/i18n/format'
import type { AttendanceState } from '@/lib/model'

/**
 * El text del cartell. Funcions perquè la paret, la fitxa, l'animació i la vista prèvia de la junta
 * diguin el mateix.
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

/** La resposta pròpia passa davant de l'estat del pla. El «no» no s'estampa. */
export function segellDe(mine: AttendanceState | null, left: number | null): Segell | null {
  if (mine === 'asistio') return 'aqui'
  if (mine === 'si') return 'hiVas'
  if (mine === 'potser') return 'potser'
  if (mine === 'espera') return 'cua'
  if (mine === 'sollicitat') return 'demanada'
  return left === 0 ? 'ple' : null
}
