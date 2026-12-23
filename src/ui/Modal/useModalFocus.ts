import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react'

/**
 * Escape, tabulador, scroll i retorn del focus. Amb diàlegs apilats només escolta el de
 * dalt.
 */

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

/** Els diàlegs oberts, del primer al de més amunt. */
const stack: object[] = []

/** El que es fa servir de `CloseWatcher`; no hi és a tots els navegadors. */
interface Vigilant {
  onclose: (() => void) | null
  destroy: () => void
}

/**
 * Perquè l'enrere d'Android tanqui el que hi ha obert. També rep l'Escape, i per això
 * amb ell el teclat no l'ha de tornar a tractar.
 */
const vigilant = (): (new () => Vigilant) | undefined =>
  'CloseWatcher' in window ? (window.CloseWatcher as new () => Vigilant) : undefined

export function useModalFocus(panel: RefObject<HTMLElement | null>, onClose: () => void): void {
  const tanca = useRef(onClose)
  useLayoutEffect(() => {
    tanca.current = onClose
  }, [onClose])

  // Un de sol mentre el diàleg és obert: tornar-lo a crear sense un toc el faria
  // agrupar amb el de sota.
  useEffect(() => {
    const Vigila = vigilant()
    if (Vigila === undefined) return
    const watcher = new Vigila()
    watcher.onclose = () => {
      tanca.current()
    }
    return () => {
      watcher.destroy()
    }
  }, [])

  useEffect(() => {
    const me = {}
    stack.push(me)

    const opener = document.activeElement
    const root = document.documentElement
    const before = root.style.overflow
    root.style.overflow = 'hidden'

    // El primer element que es pot enfocar, i si no n'hi ha cap, el panell.
    // Sense això el focus es queda al botó de sota i el teclat segueix parlant
    // amb una pantalla que ja no es veu.
    const first = panel.current?.querySelector<HTMLElement>(FOCUSABLE)
    ;(first ?? panel.current)?.focus()

    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== me) return

      if (e.key === 'Escape') {
        if (vigilant() === undefined) onClose()
        return
      }
      if (e.key !== 'Tab' || panel.current === null) return

      const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)]
      const firstItem = items[0]
      const lastItem = items[items.length - 1]
      if (firstItem === undefined || lastItem === undefined) {
        e.preventDefault()
        return
      }

      // Clicar el fons del panell hi deixa el focus a ell, que no és cap dels elements.
      const fora = !items.some((item) => item === document.activeElement)
      if (e.shiftKey && (fora || document.activeElement === firstItem)) {
        e.preventDefault()
        lastItem.focus()
      } else if (!e.shiftKey && (fora || document.activeElement === lastItem)) {
        e.preventDefault()
        firstItem.focus()
      }
    }

    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      stack.splice(stack.indexOf(me), 1)
      root.style.overflow = before
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [panel, onClose])
}
