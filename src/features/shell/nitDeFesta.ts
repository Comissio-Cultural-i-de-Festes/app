import { eventPhase } from '@/features/event/phase'
import { APP_TIME_ZONE } from '@/i18n/format'
import type { EventRow } from '@/lib/schema'

/**
 * Si ara mateix hi ha una festa i és fosc.
 *
 * LES DUES COSES. Només «en curs» faria fosca l'app tot un cap de setmana de
 * casa rural, dissabte al migdia al sol inclòs; només l'hora la faria fosca cada
 * nit de l'any, i qui la mira al sofà un dimarts no necessita res d'això. Junts
 * vol dir que hi ha gent en una sala, que és quan la pantalla molesta.
 *
 * Una reunió no compta: es fa amb els llums encesos.
 *
 * L'hora és la d'on passa la festa i no la del mòbil, com la resta d'hores de
 * l'app (`APP_TIME_ZONE`).
 */

const FA_FOSC = 20
const FA_CLAR = 7

function horaLocal(now: number): number {
  const hour = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    hourCycle: 'h23',
    timeZone: APP_TIME_ZONE,
  }).format(now)
  return Number(hour)
}

type Hores = Pick<EventRow, 'tipo' | 'starts_at' | 'ends_at'>

export function esNitDeFesta(events: readonly Hores[], now: number): boolean {
  const hora = horaLocal(now)
  if (hora < FA_FOSC && hora >= FA_CLAR) return false
  return events.some(
    (e) => e.tipo !== 'reunio' && eventPhase(e.starts_at, e.ends_at, now) === 'live',
  )
}
