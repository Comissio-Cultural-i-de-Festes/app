import type { EventRow } from '@/lib/schema'

/**
 * Les hores de la porta, les de `junta_home()` (migració 89): si canvien, cal canviar també l'SQL.
 * En un fitxer a part per no arrencar el client de Supabase.
 */

export const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS

/** Vuit hores enrere: el que dura la porta d'una festa d'una nit, des que comença. */
export const JUNTA_BACK_MS = 8 * HOUR_MS

/** Trenta hores endavant: quan un esdeveniment entra a la porta. */
export const JUNTA_AHEAD_MS = 30 * HOUR_MS

/** Vuit hores després de començar o quan s'acaba, el que sigui més tard. */
export function surtDeLaPorta(e: Pick<EventRow, 'starts_at' | 'ends_at'>): number {
  const starts = Date.parse(e.starts_at)
  const ends = e.ends_at === null ? Number.NEGATIVE_INFINITY : Date.parse(e.ends_at)
  return Math.max(starts + JUNTA_BACK_MS, ends)
}

/** Si `junta_home()` posaria aquest esdeveniment a la porta ara. */
export function aLaPorta(
  e: Pick<EventRow, 'starts_at' | 'ends_at' | 'published'>,
  now: number,
): boolean {
  return e.published && Date.parse(e.starts_at) <= now + JUNTA_AHEAD_MS && surtDeLaPorta(e) >= now
}

/** Fins quan es pot fitxar des de la fitxa. Límit només de la interfície: `check_in` no en posa. */
export const PORTA_TANCA_MS = 7 * DAY_MS
