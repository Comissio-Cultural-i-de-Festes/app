import { env } from '@/config/env'

import { INTL_LOCALE, type Locale } from './locales'

/** Tot es formata en la zona de l'associació, no en la del mòbil. */
export const APP_TIME_ZONE = env.timeZone

const dtfCache = new Map<string, Intl.DateTimeFormat>()

function dtf(locale: Locale, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}:${JSON.stringify(options)}`
  const hit = dtfCache.get(key)
  if (hit) return hit
  const made = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    timeZone: APP_TIME_ZONE,
    ...options,
  })
  dtfCache.set(key, made)
  return made
}

export const formatDayMonth = (d: Date, l: Locale): string =>
  dtf(l, { day: 'numeric', month: 'short' }).format(d)

/** Per a dates d'altres cursos: any i sense dia, que a 52 px no hi cap. */
export const formatMonthYear = (d: Date, l: Locale): string =>
  dtf(l, { month: 'short', year: 'numeric' }).format(d)

export const formatTime = (d: Date, l: Locale): string =>
  dtf(l, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d)

export const formatDateTime = (d: Date, l: Locale): string =>
  dtf(l, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(d)

/**
 * Intl no dona sufixos ordinals. El gènere canvia: l'escola és femenina i el càrrec
 * masculí.
 */
export function formatOrdinal(n: number, l: Locale, gender: 'm' | 'f' = 'm'): string {
  if (l === 'en') {
    const teens = n % 100
    if (teens >= 11 && teens <= 13) return `${String(n)}th`
    const last = n % 10
    return `${String(n)}${last === 1 ? 'st' : last === 2 ? 'nd' : last === 3 ? 'rd' : 'th'}`
  }

  if (l === 'es') return `${String(n)}.${gender === 'f' ? 'ª' : 'º'}`

  // En català, els quatre primers ordinals s'abreugen a partir de les seves
  // paraules: primer, segon, tercer, quart. Des de cinquè endavant, tots
  // acaben en -è. El femení (primera, segona, cinquena) sempre és en -a.
  if (gender === 'f') return `${String(n)}a`
  const special: Record<number, string> = { 1: 'r', 2: 'n', 3: 'r', 4: 't' }
  return `${String(n)}${special[n] ?? 'è'}`
}

/** Només on la data va sencera; en una etiqueta és massa llarga. */
export const formatDateLong = (d: Date, l: Locale): string =>
  dtf(l, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(d)

/**
 * Per a estades de més d'un dia, sense hora. `formatRange` abreuja bé en cada idioma.
 */
export const formatDayRange = (from: Date, to: Date, l: Locale): string =>
  dtf(l, { weekday: 'long', day: 'numeric', month: 'long' }).formatRange(from, to)

export const formatMonthShort = (d: Date, l: Locale): string => dtf(l, { month: 'short' }).format(d)

/** Sense any: l'activitat ja identifica la nit. */
export const formatMonthLong = (d: Date, l: Locale): string => dtf(l, { month: 'long' }).format(d)

export const formatDayNumber = (d: Date, l: Locale): string => dtf(l, { day: 'numeric' }).format(d)

export const formatWeekdayLong = (d: Date, l: Locale): string =>
  dtf(l, { weekday: 'long' }).format(d)

/**
 * No és un instant: és la mitjanit UTC del dia local. Només per comparar dies entre
 * ells.
 */
export function zonedDayStart(date: Date): number {
  const parts = dtf('en', { year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? ''
  return Date.UTC(Number(get('year')), Number(get('month')) - 1, Number(get('day')))
}

/**
 * L'hora del dia, de 0 a 23, en el rellotge de `date` a la zona horària de
 * l'associació.
 */
export function zonedHour(date: Date): number {
  const hour = dtf('en', { hour: '2-digit', hourCycle: 'h23' }).formatToParts(date)
  return Number(hour.find((p) => p.type === 'hour')?.value ?? '0')
}

const DAY_MS = 86_400_000

/** Dies sencers des d'avui fins a `date`, a la zona horària de l'associació. */
export function daysUntil(date: Date, now: Date = new Date()): number {
  return Math.round((zonedDayStart(date) - zonedDayStart(now)) / DAY_MS)
}

const nfCache = new Map<Locale, Intl.NumberFormat>()

function nf(locale: Locale): Intl.NumberFormat {
  const hit = nfCache.get(locale)
  if (hit) return hit
  const made = new Intl.NumberFormat(INTL_LOCALE[locale])
  nfCache.set(locale, made)
  return made
}

/** Una durada partida en el número i el que va darrere: «13» + «h 15». */
export interface HoresParts {
  /** Les hores, o els minuts quan no arriba a una hora. */
  readonly xifra: string
  /** «h 15», «h», «min». */
  readonly unitat: string
}

/**
 * «2 h 30» i no «2:30», que es llegiria com una hora. Partida en número i unitat per a
 * les xifres grans.
 */
export function horesParts(minuts: number, l: Locale): HoresParts {
  const total = Math.max(0, Math.round(minuts))
  if (total > 0 && total < 60) return { xifra: nf(l).format(total), unitat: 'min' }

  const hores = Math.floor(total / 60)
  const resta = total % 60
  return {
    xifra: nf(l).format(hores),
    unitat: resta === 0 ? 'h' : `h ${String(resta).padStart(2, '0')}`,
  }
}

/** El mateix, en una sola cadena. */
export function formatHores(minuts: number, l: Locale): string {
  const { xifra, unitat } = horesParts(minuts, l)
  return `${xifra} ${unitat}`
}

const sfCache = new Map<Locale, Intl.NumberFormat>()

function sf(locale: Locale): Intl.NumberFormat {
  const hit = sfCache.get(locale)
  if (hit) return hit
  const made = new Intl.NumberFormat(INTL_LOCALE[locale], { signDisplay: 'exceptZero' })
  sfCache.set(locale, made)
  return made
}

/** `exceptZero`: el zero no porta signe. */
export const formatSigned = (n: number, l: Locale): string => sf(l).format(n)
