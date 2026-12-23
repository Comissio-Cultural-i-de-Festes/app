/**
 * Temps que falta de debò (`daysUntil` compta dies naturals). Sempre es trunca, i un moment ja
 * passat és zero.
 */

const MINUTE_MS = 60_000
const HOUR_MS = 3_600_000
const DAY_MS = 86_400_000

export interface Countdown {
  /** Ja ha passat: la pantalla ha de deixar de comptar. */
  readonly done: boolean
  readonly days: number
  readonly hours: number
  readonly minutes: number
  /** Total, per si una pantalla vol decidir amb un sol número. */
  readonly totalMs: number
}

export function countdown(target: string | Date, now: number = Date.now()): Countdown {
  const at = (target instanceof Date ? target : new Date(target)).getTime()
  const left = Math.max(0, at - now)

  return {
    done: left === 0,
    days: Math.floor(left / DAY_MS),
    hours: Math.floor((left % DAY_MS) / HOUR_MS),
    minutes: Math.floor((left % HOUR_MS) / MINUTE_MS),
    totalMs: left,
  }
}

/** La unitat més gran que encara diu alguna cosa. Torna les peces, i la pantalla les tradueix. */
export type CountdownShape =
  | { readonly kind: 'days'; readonly days: number; readonly hours: number }
  | { readonly kind: 'hours'; readonly hours: number; readonly minutes: number }
  | { readonly kind: 'minutes'; readonly minutes: number }
  | { readonly kind: 'now' }

export function countdownShape(c: Countdown): CountdownShape {
  if (c.done) return { kind: 'now' }
  if (c.days > 0) return { kind: 'days', days: c.days, hours: c.hours }
  if (c.hours > 0) return { kind: 'hours', hours: c.hours, minutes: c.minutes }
  // Menys d'un minut és «1 m»: un zero sense `done` sembla una pantalla encallada.
  return { kind: 'minutes', minutes: Math.max(1, c.minutes) }
}

/** Torna clau i variables. No es diu `count` perquè i18next hi buscaria `_one`/`_other`. */
export interface CountdownLabel {
  readonly key: string
  readonly vars: Record<string, number>
}

export function countdownLabel(shape: CountdownShape): CountdownLabel {
  switch (shape.kind) {
    case 'days':
      return {
        key: 'event.teaser.inDaysHours',
        vars: { days: shape.days, hours: shape.hours },
      }
    case 'hours':
      return {
        key: 'event.teaser.inHoursMinutes',
        vars: { hours: shape.hours, minutes: shape.minutes },
      }
    case 'minutes':
      return { key: 'event.teaser.inMinutes', vars: { minutes: shape.minutes } }
    case 'now':
      return { key: 'event.teaser.rightNow', vars: {} }
  }
}
