import { type MouseEvent, useSyncExternalStore } from 'react'

import type { AttendanceState } from '@/lib/model'
import { after, motionAllowed, move } from '@/ui/motion'

import type { Gent } from '@/ui/Guarnit/Guarnit'

import type { PlaDeFitxa } from './CartellFitxa'
import { titleIsHidden } from './title'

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
  /** Qui hi va, perquè les decoracions no apareguin de cop en aterrar. */
  readonly gent: Gent | null
  /** D'on ha sortit, en píxels de pantalla. */
  readonly from: DOMRect
  readonly now: number
  /** La paret tal com era, per desfer-la a sota mentre el cartell creix. */
  readonly fons: Fons
}

interface Fons {
  readonly node: HTMLElement
  readonly y: number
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

/**
 * Una còpia muda de la paret. Sense ids ni encapçalaments, que hi serien dues vegades,
 * i sense el cartell que s'enlaira, que és a sobre.
 */
function copia(paret: HTMLElement, id: string): HTMLElement {
  const node = paret.cloneNode(true) as HTMLElement
  for (const amb of node.querySelectorAll('[id]')) amb.removeAttribute('id')
  for (const h of node.querySelectorAll('h1')) h.remove()
  const seu = node.querySelector<HTMLElement>(`[data-cartell="${id}"]`)
  if (seu !== null) seu.style.visibility = 'hidden'
  return node
}

/** Al clic de l'enllaç d'un cartell, abans que navegui. */
export function enlaira(
  clic: MouseEvent<HTMLElement>,
  pla: Omit<Vol, 'from' | 'now' | 'fons'>,
): void {
  // En una pestanya nova la paret no es mou d'on és.
  if (clic.button !== 0 || clic.metaKey || clic.ctrlKey || clic.shiftKey || clic.altKey) return
  // Un pla tapat no té cap cartell que pugui créixer.
  if (titleIsHidden(pla.event.titulo)) return
  const link = clic.currentTarget
  const cartell = link.querySelector('[data-cartell]')
  if (cartell === null || !motionAllowed()) return
  const paret = link.closest('main')
  if (paret === null) return
  posa({
    ...pla,
    from: cartell.getBoundingClientRect(),
    now: Date.now(),
    fons: { node: copia(paret, pla.event.id), y: window.scrollY },
  })
}

/** Els que ja s'han vist marxar: a la tornada, la paret que hi ha és la de debò. */
const desfets = new WeakSet<Vol>()

/** Posa la còpia de la paret a `lloc` i l'esvaeix, un sol cop per vol. */
export function desfaLaParet(pla: Vol, lloc: HTMLElement): void {
  if (desfets.has(pla)) return
  desfets.add(pla)
  const { node, y } = pla.fons
  node.style.marginTop = `${String(-y)}px`
  lloc.append(node)
  after(move(lloc, [{ opacity: 1 }, { opacity: 0 }], { length: 'func', leaving: true }), () => {
    node.remove()
  })
}

/** El d'ara mateix, fora de cap render. */
export const actual = (): Vol | null => vol

/**
 * Sense oients el vol s'acaba, perquè no passi a la sessió següent. Fora del hook per
 * no resubscriure's.
 */
function escolta(o: () => void): () => void {
  oients.add(o)
  return () => {
    oients.delete(o)
    if (oients.size === 0) vol = null
  }
}

export function useVol(): Vol | null {
  return useSyncExternalStore(escolta, actual)
}
