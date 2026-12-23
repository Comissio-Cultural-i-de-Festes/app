import { aLaPorta } from './finestra'
import type { DoorNow } from './homeApi'
import { PORTA_TRIADA_KEY } from './portes'

/**
 * Les portes de l'últim cop amb xarxa, per obrir l'escàner sense cobertura (les lectures van a la
 * cua `SCANS`). Es desen per persona i sense recomptes, que envellirien. No donen permís: el
 * servidor refusa les lectures de qui no és de la junta.
 */

export interface PortaRecordada {
  readonly id: string
  readonly titulo: string | null
  readonly starts_at: string
  readonly ends_at: string | null
}

export interface Recordades {
  /** Quan es van desar, per poder-ho dir. */
  readonly desat: number
  readonly portes: readonly PortaRecordada[]
}

const PREFIX = 'comi.junta.portes.'
const key = (userId: string) => `${PREFIX}${userId}`

export function recordaPortes(
  userId: string,
  portes: readonly DoorNow[],
  now: number = Date.now(),
): void {
  const data: Recordades = {
    desat: now,
    portes: portes.map((p) => ({
      id: p.id,
      titulo: p.titulo,
      starts_at: p.starts_at,
      ends_at: p.ends_at ?? null,
    })),
  }
  try {
    localStorage.setItem(key(userId), JSON.stringify(data))
  } catch {
    // Sense on desar-ho, el mòbil es queda com abans d'això: sense camí a
    // l'escàner si obre en fred sense xarxa. No hi ha res més a fer.
  }
}

/** Les desades que encara són a la porta ara, o null si no n'hi ha cap. */
export function portesRecordades(userId: string, now: number = Date.now()): Recordades | null {
  let parsed: unknown
  try {
    const raw = localStorage.getItem(key(userId))
    if (raw === null) return null
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!esRecordades(parsed)) return null
  const portes = parsed.portes.filter((p) => aLaPorta({ ...p, published: true }, now))
  return portes.length === 0 ? null : { desat: parsed.desat, portes }
}

/** En tancar la sessió esborra les portes i la tria de tothom en aquest mòbil. */
export function oblidaLesPortes(): void {
  try {
    const claus: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k?.startsWith(PREFIX) === true) claus.push(k)
    }
    for (const k of claus) localStorage.removeItem(k)
    localStorage.removeItem(PORTA_TRIADA_KEY)
  } catch {
    // Sense accés a l'emmagatzematge tampoc no hi pot haver res desat.
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** `Number.isFinite` no n'hi ha prou: `new Date(1e300)` és invàlida i fa petar `formatTime`. */
const dataValida = (ms: number) => Number.isFinite(ms) && !Number.isNaN(new Date(ms).getTime())

// El que hi ha a `localStorage` pot venir d'una altra versió.
function esRecordades(x: unknown): x is Recordades {
  if (typeof x !== 'object' || x === null) return false
  const r = x as { desat?: unknown; portes?: unknown }
  return (
    typeof r.desat === 'number' &&
    dataValida(r.desat) &&
    Array.isArray(r.portes) &&
    r.portes.every(esPorta)
  )
}

function esPorta(x: unknown): x is PortaRecordada {
  if (typeof x !== 'object' || x === null) return false
  const p = x as Record<string, unknown>
  return (
    typeof p.id === 'string' &&
    UUID.test(p.id) &&
    (p.titulo === null || typeof p.titulo === 'string') &&
    typeof p.starts_at === 'string' &&
    dataValida(Date.parse(p.starts_at)) &&
    (p.ends_at === null || (typeof p.ends_at === 'string' && dataValida(Date.parse(p.ends_at))))
  )
}
