import { endOfEvent } from '@/lib/eventEnd'

/** Si l'activitat ha de venir, és en curs o ja ha passat, amb el final d'`eventEnd`. */

export type EventPhase = 'upcoming' | 'live' | 'over'

export function eventPhase(startsAt: string, endsAt: string | null, now: number): EventPhase {
  if (now < new Date(startsAt).getTime()) return 'upcoming'
  return now < endOfEvent(startsAt, endsAt) ? 'live' : 'over'
}
