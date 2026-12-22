import type { CalendarEvent } from '@/lib/ics'
import type { EventRow } from '@/lib/schema'

import { downloadIcs, markAdded } from './icsStore'

/**
 * Es marca abans de baixar: si escriure falla, val més una marca de més que oferir-ho
 * per sempre.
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
