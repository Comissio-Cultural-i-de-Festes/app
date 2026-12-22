import { useCallback, useEffect, useState } from 'react'

import { flushIdeas, queuedIdeas } from './api'

/** Viu a la llista i no al formulari, que es tanca en publicar. */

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
