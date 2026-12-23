import { useEffect, useRef } from 'react'
import { NavigationType, useLocation, useNavigationType } from 'react-router'

/**
 * En canviar de pantalla, el focus va al títol; en tornar, a l'enllaç d'on es va
 * marxar. Sense això es queda al `body` i un lector de pantalla no diu res.
 */

/** Quant s'espera el contingut que arriba tard. */
const WAIT_MS = 1500
const INTERRUPT = ['keydown', 'pointerdown', 'touchstart'] as const

const visible = (el: Element) => el.closest('[inert], [aria-hidden="true"]') === null

export function useFocusDePantalla(): void {
  const { pathname, key } = useLocation()
  const type = useNavigationType()
  const keyRef = useRef(key)
  const pathRef = useRef(pathname)
  const leftBy = useRef(new Map<string, string>())

  useEffect(() => {
    const note = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null
      const href = link?.getAttribute('href')
      if (href != null) leftBy.current.set(keyRef.current, href)
    }
    document.addEventListener('click', note, true)
    return () => {
      document.removeEventListener('click', note, true)
    }
  }, [])

  useEffect(() => {
    keyRef.current = key
    if (pathRef.current === pathname) return
    pathRef.current = pathname

    const href = type === NavigationType.Pop ? leftBy.current.get(key) : undefined
    let moved: Element | null = null

    const move = (orTitle: boolean) => {
      // Només quan encara no s'ha mogut, o quan el que tenia el focus ha desaparegut.
      if (moved?.isConnected === true) return
      const at = document.activeElement
      // Un camp amb focus automàtic o un diàleg se'l queden.
      if (at?.matches('input, textarea, select') === true) return
      if (at?.closest('[role="dialog"]') != null) return

      // Un element amagat (la navegació d'escriptori al mòbil, el cartell mentre
      // vola) no agafa el focus: es prova el següent, o es torna a provar.
      const take = (el: Element) => {
        if (!(el instanceof HTMLElement) || !visible(el)) return false
        if (el.tagName === 'H1') el.tabIndex = -1
        el.focus({ preventScroll: true })
        if (document.activeElement !== el) return false
        moved = el
        return true
      }
      if (href !== undefined) {
        const links = [...document.querySelectorAll('a[href]')]
        if (links.filter((a) => a.getAttribute('href') === href).some(take)) return
        if (!orTitle) return
      }
      void [...document.querySelectorAll('h1')].some(take)
    }

    const retry = setInterval(() => {
      move(false)
    }, 100)
    const stop = () => {
      clearInterval(retry)
      clearTimeout(timer)
      for (const name of INTERRUPT) window.removeEventListener(name, stop, true)
    }
    const timer = setTimeout(() => {
      move(true)
      stop()
    }, WAIT_MS)
    for (const name of INTERRUPT) window.addEventListener(name, stop, true)
    move(false)
    return stop
  }, [pathname, key, type])
}
