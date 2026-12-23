import { hasEnded } from '@/lib/eventEnd'

import type { MemberNight } from './api'

/**
 * Treu les futures, amb el criteri d'`@/lib/eventEnd`: una festa en curs encara no és «on ha
 * estat».
 */
export function pastNights(rows: readonly MemberNight[], now: number): MemberNight[] {
  return rows.filter((r) => hasEnded(r.starts_at, r.ends_at, now))
}

/** De la més recent a la més antiga. Desempata per id perquè PostgREST no garanteix l'ordre. */
export function sortNights(rows: readonly MemberNight[]): MemberNight[] {
  return [...rows].sort((a, b) => {
    const byDate = b.starts_at.localeCompare(a.starts_at)
    return byDate === 0 ? a.event_id.localeCompare(b.event_id) : byDate
  })
}
