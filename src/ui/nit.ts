import { useLayoutEffect } from 'react'

/**
 * La nit és automàtica i va a l'arrel (`:root[data-tema='nit']`). Es compta, perquè
 * tancar l'escàner no encengui el rebedor. `useLayoutEffect` pel primer fotograma.
 */

const asking = new Set<symbol>()

function apply(): void {
  const root = document.documentElement
  if (asking.size > 0) root.dataset.tema = 'nit'
  else delete root.dataset.tema
  // La barra d'estat d'Android i la del navegador, del color del fons que hi ha
  // ara. El del manifest és el de dia i només val per a la pantalla d'arrencada.
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', getComputedStyle(root).getPropertyValue('--ds-bg-app').trim())
}

/** Demana la nit mentre el component hi és i `active` és cert. */
export function useNit(active = true): void {
  useLayoutEffect(() => {
    if (!active) return
    const me = Symbol('nit')
    asking.add(me)
    apply()
    return () => {
      asking.delete(me)
      apply()
    }
  }, [active])
}
