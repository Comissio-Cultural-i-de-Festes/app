import { endOfEvent } from '@/lib/eventEnd'

/**
 * La mateixa regla que `private.checkin_open_at()` (migració 36), que és la que decideix. Aquí
 * només serveix per no ensenyar un botó que respondria «tancat».
 */

const HOUR_MS = 3_600_000

/** Una hora abans de començar ja s'hi val: la gent arriba abans. */
export const OPENS_BEFORE_MS = HOUR_MS
/** I una hora després d'acabar, per qui se'n recorda mentre plega. */
export const CLOSES_AFTER_MS = HOUR_MS

export interface Window {
  readonly opens: number
  readonly closes: number
}

export function checkinWindow(startsAt: string, endsAt: string | null): Window {
  const starts = new Date(startsAt).getTime()
  return { opens: starts - OPENS_BEFORE_MS, closes: endOfEvent(startsAt, endsAt) + CLOSES_AFTER_MS }
}

export function isOpen(w: Window, now: number): boolean {
  return now >= w.opens && now < w.closes
}
