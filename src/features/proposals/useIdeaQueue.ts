import { useCallback, useEffect, useState } from 'react'

import { flushIdeas, queuedIdeas } from './api'

/**
 * Idees apuntades sense senyal, i fer que s'enviïn.
 *
 * La mateixa forma que la cua de la porta, per un motiu més petit: no hi ha
 * ningú davant teu, però una idea escrita en un tren i perduda en un túnel és
 * una idea que ningú no torna a escriure.
 *
 * Viu a la pantalla de la llista en lloc del formulari, perquè el formulari es
 * tanca en el moment que algú prem publicar — una cua que només es buida en una
 * pantalla que ningú no té oberta és una cua que mai no es buida.
 */

const RETRY_MS = 20_000

export interface IdeaQueue {
  readonly queued: number
  readonly online: boolean
  readonly refresh: () => void
}

export function useIdeaQueue(onSent: () => void): IdeaQueue {
  const [queued, setQueued] = useState(0)
  const [online, setOnline] = useState(() => navigator.onLine)

  const refresh = useCallback(() => {
    void queuedIdeas().then(setQueued)
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  useEffect(() => {
    const drain = () => {
      void flushIdeas().then((sent) => {
        refresh()
        // Només quan alguna cosa s'ha mogut de veritat: tornar a carregar la llista a
        // cada tic de vint segons seria una petició que ningú no ha demanat.
        if (sent > 0) onSent()
      })
    }
    const wentOnline = () => {
      setOnline(true)
      drain()
    }
    const wentOffline = () => {
      setOnline(false)
    }

    window.addEventListener('online', wentOnline)
    window.addEventListener('offline', wentOffline)
    // `online` salta quan canvia l'estat, no quan es recupera una connexió que el
    // navegador no ha notat (un túnel, un portal captiu), i per això hi ha un
    // sondeig lent al darrere.
    const timer = window.setInterval(() => {
      if (navigator.onLine) drain()
    }, RETRY_MS)

    return () => {
      window.removeEventListener('online', wentOnline)
      window.removeEventListener('offline', wentOffline)
      window.clearInterval(timer)
    }
  }, [refresh, onSent])

  return { queued, online, refresh }
}
