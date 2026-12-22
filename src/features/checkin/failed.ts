/**
 * Refusos rebuts quan ningú mirava. A `localStorage` i no a la cua perquè ja no s'han
 * d'enviar, i no caduquen.
 */

const KEY = 'comi.checkin.failed'

/** Els veredictes que no són «fitxat», i `refusat` quan el compte no té permís. */
export type FailedState = 'lluny' | 'tancat' | 'sense_lloc' | 'no_hi_es' | 'refusat'

export interface FailedCheckin {
  /** De qui era. Els d'abans no ho deien: vegeu `adoptOrphans`. */
  readonly owner?: string | undefined
  /** El `client_request_id` del fitxatge, que ja era únic. */
  readonly id: string
  readonly eventId: string
  readonly estat: FailedState
  /** Només per a `lluny`; la resta no en tenen. */
  readonly metres: number | null
  readonly takenAt: number
}

function read(): FailedCheckin[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw === null) return []
    const rows: unknown = JSON.parse(raw)
    return Array.isArray(rows) ? (rows as FailedCheckin[]) : []
  } catch {
    // Mode privat, emmagatzematge bloquejat, o un JSON que algú ha tocat a mà.
    return []
  }
}

function write(rows: readonly FailedCheckin[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(rows))
  } catch {
    // No hi ha res a fer: l'avís no sortirà, i és millor això que petar el
    // drenatge de la cua, que és el que ens ha portat aquí.
  }
}

export function failedCheckins(userId: string): FailedCheckin[] {
  return read()
    .filter((row) => row.owner === userId)
    .sort((a, b) => a.takenAt - b.takenAt)
}

/** El mateix que `settleOrphans`, per als refusos. */
export function settleFailedOrphans(de: string | null): void {
  const rows = read()
  if (rows.every((row) => row.owner !== undefined)) return
  write(
    rows.flatMap((row) =>
      row.owner !== undefined ? row : de === null ? [] : { ...row, owner: de },
    ),
  )
}

/** Idempotent per `id`: la cua pot reintentar el mateix fitxatge. */
export function rememberFailed(entry: FailedCheckin): void {
  const rows = read().filter((row) => row.id !== entry.id)
  write([...rows, entry])
}

export function forgetFailed(id: string): void {
  write(read().filter((row) => row.id !== id))
}

/** Quan ja s'ha fitxat, el refús d'abans no té res a dir. */
export function forgetFailedAt(eventId: string, userId: string | undefined): void {
  write(read().filter((row) => row.eventId !== eventId || row.owner !== userId))
}

/** En tancar sessió s'esborren els del compte que surt: el telèfon es comparteix. */
export function clearFailedCheckins(userId: string): void {
  write(read().filter((row) => row.owner !== undefined && row.owner !== userId))
}
