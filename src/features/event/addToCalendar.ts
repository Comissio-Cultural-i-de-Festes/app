import type { CalendarEvent } from '@/lib/ics'
import type { EventRow } from '@/lib/schema'

import { downloadIcs, markAdded } from './icsStore'

/**
 * Baixa el fitxer i ho apunta, o diu que no ha pogut.
 *
 * Es marca abans de baixar: si l'escriptura falla —Safari en privat llança— val
 * més una marca d'una descàrrega que no ha passat que oferir-la per sempre a qui
 * ja la té. La fila permanent ja convida a tornar-hi.
 */
export function addToCalendar(event: EventRow): boolean {
  markAdded(event.id)
  return downloadIcs([toCalendarEvent(event)])
}

function toCalendarEvent(event: EventRow): CalendarEvent {
  return {
    id: event.id,
    titol: event.titulo ?? '',
    startsAt: event.starts_at,
    endsAt: event.ends_at,
    ubicacio: event.ubicacion,
    descripcio: event.descripcion,
  }
}
