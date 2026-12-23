import type { EventRow } from '@/lib/schema'

const HORA = 60 * 60 * 1000

/**
 * Si encara hi pot haver algú buscant cotxe per tornar.
 *
 * Sense hora de final no se sap quan es torna: una casa rural són dues o tres nits.
 */
export function faltaTornar(event: Pick<EventRow, 'starts_at' | 'ends_at'>, now: Date): boolean {
  const fins =
    event.ends_at === null
      ? new Date(event.starts_at).getTime() + 72 * HORA
      : new Date(event.ends_at).getTime() + 24 * HORA
  return now.getTime() < fins
}
