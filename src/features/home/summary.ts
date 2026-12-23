import { zonedDayStart } from '@/i18n/format'
import type { AttendanceState } from '@/lib/model'
import type { Gent } from '@/ui/Guarnit/Guarnit'

/**
 * Una fila per esdeveniment des de `resum_assistencies()`. L'inici d'«avui» el posa el
 * client (`VITE_TIME_ZONE`).
 */

export interface Face {
  readonly user_id: string
  readonly avatar_url: string | null
  readonly created_at: string
}

export interface EventSummary {
  readonly event_id: string
  /** Sí i fitxats: el número de «hi van» i el que es resta de les places. */
  readonly going: number
  /** Només els fitxats. */
  readonly attended: number
  readonly mine: AttendanceState | null
  /** Quan vaig contestar el primer cop: és on el servidor posa la meva cara. */
  readonly mine_at: string | null
  /** Les cinc últimes persones que hi van, de la més nova a la més vella. */
  readonly faces: readonly Face[]
  /** Quanta gent hi va i ha contestat avui, sense mi. */
  readonly recent_total: number
  /** Els dos noms més nous d'aquests. */
  readonly recent: readonly string[]
}

/** Quantes cares torna el servidor: les que pinta la fitxa. */
export const FACES = 5

export function emptySummary(eventId: string): EventSummary {
  return {
    event_id: eventId,
    going: 0,
    attended: 0,
    mine: null,
    mine_at: null,
    faces: [],
    recent_total: 0,
    recent: [],
  }
}

export function summaryOf(summaries: readonly EventSummary[], eventId: string): EventSummary {
  return summaries.find((s) => s.event_id === eventId) ?? emptySummary(eventId)
}

/** Si el d'aquest esdeveniment ja ha arribat. */
export function hiEs(summaries: readonly EventSummary[], eventId: string): boolean {
  return summaries.some((s) => s.event_id === eventId)
}

/** Hi compta: ha dit que sí o ja ha passat per la porta. */
export function isGoing(estado: AttendanceState | null): boolean {
  return estado === 'si' || estado === 'asistio'
}

const MINUTE_MS = 60_000
const HOUR_MS = 3_600_000
const dayStarts = new Map<number, string>()

/**
 * Inici d'avui a la zona de l'associació, en ISO. Amb `zonedDayStart`, que té en compte
 * el canvi d'hora. Es desa per dia.
 */
export function dayStartIso(now: Date): string {
  const day = zonedDayStart(now)
  const hit = dayStarts.get(day)
  if (hit !== undefined) return hit
  let lo = (day - 14 * HOUR_MS) / MINUTE_MS
  let hi = (day + 12 * HOUR_MS) / MINUTE_MS
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (zonedDayStart(new Date(mid * MINUTE_MS)) >= day) hi = mid
    else lo = mid + 1
  }
  const iso = new Date(lo * MINUTE_MS).toISOString()
  dayStarts.set(day, iso)
  return iso
}

/** Qui ve, per guarnir el cartell. */
export function gentDe(
  { going, mine }: Pick<EventSummary, 'going' | 'mine'>,
  places: number | null,
): Gent {
  const jo = mine === 'si' || mine === 'asistio'
  return { altres: Math.max(0, going - (jo ? 1 : 0)), jo, places }
}
