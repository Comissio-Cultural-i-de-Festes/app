import { useEffect } from 'react'

import { brand } from '@/config/brand'

/**
 * El títol de la pestanya, copiat de l'encapçalament de la pantalla.
 *
 * És com un lector de pantalla diu on has anat a parar, i com es troba una pantalla
 * a l'historial. En una app d'una sola pàgina no canvia sol: totes es deien igual.
 *
 * ES LLEGEIX DEL `h1` I NO ES DEMANA A CADA PANTALLA. Són més de cinquanta i n'hi
 * hauria sempre una que se'n descuida; un `h1`, en canvi, ja n'han de tenir totes.
 */
export function useTitolDePagina(): void {
  useEffect(() => {
    const read = () => {
      const h1 = document.querySelector('h1')
      // Un títol de cartell hi va dues vegades: sencer per a qui l'escolta, i partit
      // en línies per als ulls.
      const text = (h1?.querySelector('.sr-only') ?? h1)?.textContent.trim()
      const title = text ? `${text} · ${brand.shortName}` : brand.name
      if (document.title !== title) document.title = title
    }
    read()
    const observer = new MutationObserver(read)
    observer.observe(document.body, { childList: true, subtree: true, characterData: true })
    return () => {
      observer.disconnect()
    }
  }, [])
}
