import { STALE_TIME_MS } from '@/lib/queryClient'
import type { EventRow } from '@/lib/schema'

import { aLaPorta } from './finestra'
import type { DoorNow, JuntaHomeData } from './homeApi'
import { portaTriada, portesDe } from './portes'

/**
 * Què pinta la porta del rebedor. Les dades d'abans van davant de l'error. Sense dades, l'escàner
 * surt de la llista d'esdeveniments; si tampoc hi és, no es pinta cap botó. Amb més d'una porta
 * (migració 89), mana la triada en aquest mòbil (`portes.ts`).
 */

export interface HomeQuery {
  readonly data: JuntaHomeData | undefined
  readonly isError: boolean
  readonly fetchStatus: 'fetching' | 'paused' | 'idle'
  readonly dataUpdatedAt: number
}

export type DoorEvent = Pick<EventRow, 'id' | 'starts_at' | 'ends_at' | 'published'>

/** De quan són les dades velles. `failed`: la recàrrega no arribarà sola. */
export interface Stale {
  readonly since: number
  readonly failed: boolean
}

export type DoorView =
  /** `scannerEventId`: el camí a l'escàner que ja se sap sense la porta, o null. */
  | { readonly kind: 'loading'; readonly scannerEventId: string | null }
  | { readonly kind: 'failed'; readonly scannerEventId: string | null }
  | { readonly kind: 'none'; readonly stale: Stale | null }
  /** `porta`: la triada, o la primera. `portes`: totes, per al selector. */
  | {
      readonly kind: 'door'
      readonly porta: DoorNow
      readonly portes: readonly DoorNow[]
      readonly stale: Stale | null
    }

export function doorView(
  home: HomeQuery,
  events: readonly DoorEvent[] | undefined,
  now: number = Date.now(),
  triada: string | null = null,
): DoorView {
  if (home.data === undefined) {
    const scannerEventId = doorEventId(events, now, triada)
    // Sense xarxa la primera consulta es queda en pausa, no falla, i la
    // pantalla de càrrega duraria fins que tornés la cobertura.
    if (home.isError || home.fetchStatus === 'paused') return { kind: 'failed', scannerEventId }
    // També mentre carrega: si la llista ja sap l'esdeveniment, no cal fer esperar l'escàner.
    return { kind: 'loading', scannerEventId }
  }

  const portes = portesDe(home.data)
  const porta = portaTriada(portes, triada)
  const stale = staleness(home, now)
  return porta === null ? { kind: 'none', stale } : { kind: 'door', porta, portes, stale }
}

/**
 * Si el que es veu és vell. En pausa compta com a fallada. En marxa només compta passat el minut de
 * `staleTime`, perquè aquesta consulta no té temps màxim i es pot quedar penjada.
 */
function staleness(home: HomeQuery, now: number): Stale | null {
  if (home.isError || home.fetchStatus === 'paused') {
    return { since: home.dataUpdatedAt, failed: true }
  }
  if (home.fetchStatus === 'fetching' && now - home.dataUpdatedAt > STALE_TIME_MS) {
    return { since: home.dataUpdatedAt, failed: false }
  }
  return null
}

/** La mateixa tria de porta, feta sobre la llista, que ja ve ordenada i sense reunions. */
function doorEventId(
  events: readonly DoorEvent[] | undefined,
  now: number,
  triada: string | null,
): string | null {
  const open = (events ?? []).filter((e) => aLaPorta(e, now))
  return (open.find((e) => e.id === triada) ?? open[0])?.id ?? null
}

export function minutesAgo(since: number, now: number): number {
  return Math.max(0, Math.floor((now - since) / 60_000))
}
