import { useEffect } from 'react'

import { brand } from '@/config/brand'

/** Es llegeix del `h1` perquè cap pantalla s'oblidi el títol de la pestanya. */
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
