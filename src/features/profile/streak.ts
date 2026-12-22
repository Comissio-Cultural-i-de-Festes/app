/** La ratxa la calcula el servidor. Que s'ha llegit l'avís es desa només al mòbil. */

const KEY = 'comi.streak.ack'

/** El que torna `my_streak()`. */
export interface Streak {
  readonly actual: number
  readonly millor: number
  /** Quant valia la que s'ha trencat. Zero quan `actual` és més gran que zero. */
  readonly perduda: number
  /** L'activitat que la va trencar, en ISO. Null si no n'hi ha cap. */
  readonly trencada_el: string | null
  readonly compten: number
  readonly hi_has_anat: number
}

/** `trencada` és un estat propi: surt una vegada i després queda `cap`. */
export type StreakShape = 'cap' | 'una' | 'moltes' | 'trencada'

function readAcked(): readonly string[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw === null) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    // Mode privat, emmagatzematge bloquejat, o les dades d'algú altre sota la
    // nostra clau. Fallar cap al costat d'ensenyar l'avís és el costat innocu.
    return []
  }
}

/**
 * La clau és la data de l'activitat que la va trencar, perquè una altra trencada torni
 * a avisar.
 */
export function ackStreakBreak(trencadaEl: string): void {
  try {
    const kept = [...new Set([...readAcked(), trencadaEl])].slice(-10)
    localStorage.setItem(KEY, JSON.stringify(kept))
  } catch {
    // Res a fer. L'avís torna a sortir, i és gris i petit.
  }
}

export function wasAcked(trencadaEl: string): boolean {
  return readAcked().includes(trencadaEl)
}

/** Una ratxa viva no ensenya mai «trencada», encara que el servidor ja ho garanteix. */
export function streakShape(streak: Streak): StreakShape {
  if (streak.actual >= 2) return 'moltes'
  if (streak.actual === 1) return 'una'
  if (streak.perduda > 0 && streak.trencada_el !== null && !wasAcked(streak.trencada_el)) {
    return 'trencada'
  }
  return 'cap'
}
