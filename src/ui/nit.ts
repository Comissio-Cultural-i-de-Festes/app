import { useLayoutEffect } from 'react'

/**
 * Quan l'app es fa fosca, i qui ho demana.
 *
 * NO HI HA CAP INTERRUPTOR. De dia l'app és paper crema; mentre dura una festa,
 * i sempre a la porta, darrere la càmera i al visor de fotos, és fosca, perquè
 * una pantalla crema aixecada en una sala a les fosques és un llum a la cara de
 * qui hi ha davant. Ho decideix el que s'està fent i l'hora, i ningú no n'ha de
 * saber res.
 *
 * A L'ARREL I NO AL CONTENIDOR DE LA PANTALLA. Els valors de nit són al
 * selector `:root[data-tema='nit']` (`tokens.css`): així canvien alhora el que
 * és fora de la columna, el rebot del scroll, els fulls que surten per sobre i
 * els tokens que en citen un altre, que en un subarbre es quedarien amb el valor
 * de dia.
 *
 * COMPTAT I NO UN BOOLEÀ. L'escàner s'obre sobre un rebedor que ja és de nit, i
 * en tancar-se no l'ha d'encendre: la nit s'acaba quan no la demana ningú. En un
 * `useLayoutEffect` perquè el primer fotograma de l'escàner ja surti fosc.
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
