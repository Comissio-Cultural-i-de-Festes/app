import { env } from '@/config/env'

import { INTL_LOCALE, type Locale } from './locales'

/**
 * Dates i números, sempre a través d'Intl i mai formatats a mà.
 *
 * Els esdeveniments són nocturns, així que tot és un `timestamptz` en UTC al
 * servidor i es formata aquí en la zona de l'associació. Formatar-ho en la zona
 * del dispositiu posaria un esdeveniment de dissabte a la nit en diumenge per a
 * qui tingui el telèfon configurat en una altra zona.
 */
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

/**
 * «nov. 2023». Per a una data que no és del curs actual.
 *
 * El dia es perd i l'any s'hi posa a propòsit. Un avís de fa tres cursos
 * que es mostri com «4 de nov.» al costat d'un de la setmana passada es
 * llegeix com el novembre passat, i la columna fa 52px d'ample: dia, mes i
 * any hi fan tres línies. L'important d'una fila antiga és quin any era;
 * quin dia de novembre era, no.
 */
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
 * «12è», «2a», «2.º», «12th».
 *
 * Sense Intl: `Intl.PluralRules` amb `type: 'ordinal'` et dona la categoria,
 * no el sufix, i no hi ha cap API que doni el sufix del català. Les regles
 * són prou curtes per escriure-les.
 *
 * El gènere importa en dos dels tres idiomes i aquí no és opcional: l'escola
 * és femenina («la Politècnica va 2a») i el càrrec d'una persona és masculí
 * («vas 12è»). Equivocar-se així fa que una app es noti traduïda i no escrita.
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

/**
 * La forma llarga, per al lloc de la pantalla que escriu la data sencera.
 *
 * A qualsevol altre lloc és massa: «divendres, 12 de setembre de 2026, 21:00»
 * és una frase, i una frase dins d'una etiqueta deixa de llegir-se.
 */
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
 * «divendres, 27 – diumenge, 29 de novembre». Per a una estada de més d'un dia.
 *
 * Sense hora a posta: el que es vol saber d'una casa rural és de quin dia a
 * quin dia, i amb les dues hores la línia ja no cap en un mòbil. `formatRange`
 * i no dues dates juntades a mà, perquè cada llengua escurça diferent —en
 * català el mes només surt al final si és el mateix— i la preposició davant
 * d'«octubre» ja no es pot escriure amb una plantilla.
 */
export const formatDayRange = (from: Date, to: Date, l: Locale): string =>
  dtf(l, { weekday: 'long', day: 'numeric', month: 'long' }).formatRange(from, to)

export const formatMonthShort = (d: Date, l: Locale): string => dtf(l, { month: 'short' }).format(d)

/**
 * El mes sencer, per a les insígnies: «Can Bravo · desembre».
 *
 * Sense any a posta. Una insígnia és d'una nit concreta i la nit ja té nom al
 * costat; l'any només caldria per distingir dos desembres, i quan això passi el
 * títol de l'activitat ja serà diferent.
 */
export const formatMonthLong = (d: Date, l: Locale): string => dtf(l, { month: 'long' }).format(d)

export const formatDayNumber = (d: Date, l: Locale): string => dtf(l, { day: 'numeric' }).format(d)

export const formatWeekdayLong = (d: Date, l: Locale): string =>
  dtf(l, { weekday: 'long' }).format(d)

/**
 * Un índex per al dia natural de `date` a la zona horària de l'associació.
 *
 * NO ÉS UN INSTANT. És la mitjanit UTC d'aquella data local, que està dues
 * hores desfasada del moment en què el dia va començar de veritat a Madrid.
 * Compara'n dos entre ells —mateix dia, o quants dies hi ha entremig— i mai
 * amb una marca de temps, o tot el que hi ha entre la mitjanit i les 02:00
 * caurà al costat equivocat.
 *
 * L'aritmètica s'ha de fer amb dies de calendari i no amb marques de temps:
 * restar hores faria que una festa que comença a les 00:30 d'aquesta nit
 * sigui «demà», i una que comença a les 23:00 sigui «d'aquí 0 dies».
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
 * Una durada, en la forma que fa servir tota l'app: «2 h 30».
 *
 * UNA SOLA FORMA I NO TRES. No «2 h 30 min», que no cap a la dreta d'una fila;
 * i sobre tot no «2:30», que en aquesta app és una hora del dia —«21:00»— i es
 * llegiria com tal. És el que ja fa el compte enrere de l'esdeveniment amb
 * «6 d 4 h»: dues unitats i para.
 *
 * Els minuts van a dues xifres perquè una columna de durades quedi alineada
 * («4 h 05», no «4 h 5»), i per sota de l'hora només hi ha minuts: «45 min».
 * El zero és un valor conegut i s'escriu, «0 h», que és el que la targeta del
 * perfil ensenya a qui encara no n'ha fet cap.
 *
 * Ve partida en dos perquè les xifres grans de l'app les pinten amb el número
 * a un graó del display i la unitat dos graons més avall, i una sola cadena no
 * es pot partir sense tornar a parsejar-la.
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

/**
 * Un número que ha de dir el seu signe: «−25», «0», «+25».
 *
 * Per a una columna on hi conviuen números que resten i números que no mouen
 * res. Sense el signe, un «25» en una llista de coses que no sumen es llegeix
 * com si sumés, que és exactament el malentès que el tauler arrossegava.
 *
 * `exceptZero` i no `always` a posta: el zero no té signe. «+0» és el que
 * sortiria d'un avís posat i retirat, i llegir-lo com un guany és el mateix
 * error amb una altra cara.
 *
 * Per Intl com tota la resta de números de l'app, i no amb un `'-' + n`: el
 * separador de milers és el de l'idioma, i el signe el que la llengua escrigui
 * —avui un guionet a les tres, però això és de la llengua i no nostre—.
 */
export const formatSigned = (n: number, l: Locale): string => sf(l).format(n)
