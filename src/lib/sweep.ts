/**
 * Quan toca escombrar Storage (`my_storage_garbage`, migració 91) i com s'agrupa el resultat. Un
 * cop al dia n'hi ha prou.
 */

export const SWEEP_EVERY_MS = 24 * 60 * 60 * 1000

/** El màxim que l'API de Storage esborra d'una crida. */
export const SWEEP_BATCH = 1000
/** Cinc mil objectes per obertura: una gimcana molt gran, en un sol dia. */
export const SWEEP_ROUNDS = 5

/** La marca és per persona: un mòbil compartit no s'ha de saltar ningú. */
export function sweepMarkKey(userId: string): string {
  return `comi.sweep.at.${userId}`
}

/** `last` és el que hi hagi a localStorage: res, un número, o brossa. */
export function sweepDue(last: string | null, now: number): boolean {
  if (last === null) return true
  const at = Number(last)
  // Una marca il·legible o del futur no ha d'aturar l'escombrada per sempre.
  if (!Number.isFinite(at) || at > now) return true
  return now - at >= SWEEP_EVERY_MS
}

export interface Garbage {
  readonly bucket: string
  readonly path: string
}

/** Una crida d'esborrar per bucket, i no una per objecte. */
export function byBucket(rows: readonly Garbage[]): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const { bucket, path } of rows) {
    const list = out.get(bucket)
    if (list === undefined) out.set(bucket, [path])
    else list.push(path)
  }
  return out
}
