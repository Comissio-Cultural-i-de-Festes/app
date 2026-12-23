import { useEffect, useRef, useState } from 'react'

/**
 * Amb canvis sense desar, tocar un enllaç o recarregar pregunta abans.
 *
 * El router no sap blocar una navegació, o sigui que s'intercepta el toc a
 * l'enllaç i es repeteix si la resposta és que sí. El botó d'enrere del sistema
 * queda fora: quan arriba l'avís, l'historial ja s'ha mogut.
 */
export function useAskBeforeLeaving(dirty: boolean) {
  const [link, setLink] = useState<HTMLAnchorElement | null>(null)
  const allowed = useRef(false)

  useEffect(() => {
    if (!dirty) return
    const unload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    const click = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (!(target instanceof HTMLAnchorElement) || allowed.current) return
      if (target.target === '_blank') return
      event.preventDefault()
      event.stopPropagation()
      setLink(target)
    }
    window.addEventListener('beforeunload', unload)
    document.addEventListener('click', click, true)
    return () => {
      window.removeEventListener('beforeunload', unload)
      document.removeEventListener('click', click, true)
    }
  }, [dirty])

  return {
    asking: link !== null,
    stay: () => {
      setLink(null)
    },
    go: () => {
      allowed.current = true
      link?.click()
    },
  }
}
