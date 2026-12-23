import { type RefObject, useEffect } from 'react'

/**
 * Escape, tabulador, scroll i retorn del focus. Amb diàlegs apilats només escolta el de
 * dalt.
 */

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

/** Els diàlegs oberts, del primer al de més amunt. */
const stack: object[] = []

export function useModalFocus(panel: RefObject<HTMLElement | null>, onClose: () => void): void {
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
        onClose()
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
