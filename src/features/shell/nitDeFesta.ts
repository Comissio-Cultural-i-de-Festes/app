import { eventPhase } from '@/features/event/phase'
import { zonedHour } from '@/i18n/format'
import type { EventRow } from '@/lib/schema'

/**
 * Fosc només amb una festa en curs i de nit, en l'hora d'`APP_TIME_ZONE`. Les reunions
 * no compten.
 */

const FA_FOSC = 20
const FA_CLAR = 7

type Hores = Pick<EventRow, 'tipo' | 'starts_at' | 'ends_at'>

export function esNitDeFesta(events: readonly Hores[], now: number): boolean {
  const hora = zonedHour(new Date(now))
  if (hora < FA_FOSC && hora >= FA_CLAR) return false
  return events.some(
    (e) => e.tipo !== 'reunio' && eventPhase(e.starts_at, e.ends_at, now) === 'live',
  )
}
