/** Quan s'ha acabat una nit. */

const HOUR_MS = 3_600_000

/** `ends_at` gairebé mai s'omple: sense, es dona per acabada sis hores després de començar. */
export const IN_PROGRESS_MS = 6 * HOUR_MS

/** L'instant en què la nit es va acabar, suposant-lo si cal. */
export function endOfEvent(startsAt: string, endsAt: string | null): number {
  return endsAt === null
    ? new Date(startsAt).getTime() + IN_PROGRESS_MS
    : new Date(endsAt).getTime()
}

/** Al mil·lisegon exacte del final ja s'ha acabat. */
export function hasEnded(startsAt: string, endsAt: string | null, now: number): boolean {
  return now >= endOfEvent(startsAt, endsAt)
}
