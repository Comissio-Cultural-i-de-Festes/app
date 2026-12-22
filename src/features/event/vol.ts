import { useSyncExternalStore } from 'react'

import type { AttendanceState } from '@/lib/model'
import { motionAllowed } from '@/ui/motion'

import type { PlaDeFitxa } from './CartellFitxa'

/**
 * El cartell que hi ha a l'aire, si n'hi ha cap. Qui el pinta i com vola és a
 * `CapaDeVol`; això és el que en saben els altres: la paret, que l'enlaira, i la
 * pantalla, que mentre vola no fa la seva entrada.
 */

export interface Vol {
  readonly event: PlaDeFitxa
  readonly foto: string | null
  readonly mine: AttendanceState | null
  readonly left: number | null
  /** D'on ha sortit, en píxels de pantalla. */
  readonly from: DOMRect
  readonly now: number
}

let vol: Vol | null = null
const oients = new Set<() => void>()
export function posa(next: Vol | null): void {
  vol = next
  for (const o of oients) o()
}

/** Hi ha un cartell a l'aire: la pantalla no ha de fer la seva entrada a sota. */
export function volant(): boolean {
  return vol !== null
}

/** Al clic de l'enllaç d'un cartell, abans que navegui. */
export function enlaira(link: Element, pla: Omit<Vol, 'from' | 'now'>): void {
  const cartell = link.querySelector('[data-cartell]')
  if (cartell === null || !motionAllowed()) return
  posa({ ...pla, from: cartell.getBoundingClientRect(), now: Date.now() })
}

/** El d'ara mateix, fora de cap render. */
export const actual = (): Vol | null => vol

export function useVol(): Vol | null {
  return useSyncExternalStore((o) => {
    oients.add(o)
    return () => oients.delete(o)
  }, actual)
}
