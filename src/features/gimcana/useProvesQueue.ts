import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import { flushProves, gimcanaKeys } from './api'

/**
 * Buida la cua de proves des de la pantalla, que és on es torna a mirar. A més d'`online` hi ha un
 * interval, perquè l'esdeveniment no sempre salta.
 */

const RETRY_MS = 15_000

export function useProvesQueue(onSent?: () => void): void {
  const client = useQueryClient()
  // En un ref perquè canviar de callback no ha de reiniciar el temporitzador.
  const sentRef = useRef(onSent)
  useEffect(() => {
    sentRef.current = onSent
  })

  useEffect(() => {
    let alive = true

    const drain = () => {
      void flushProves().then((sent) => {
        if (!alive || sent === 0) return
        void client.invalidateQueries({ queryKey: gimcanaKeys.all() })
        sentRef.current?.()
      })
    }

    const wentOnline = () => {
      drain()
    }
    window.addEventListener('online', wentOnline)
    const timer = window.setInterval(() => {
      if (navigator.onLine) drain()
    }, RETRY_MS)

    // I un cop en carregar: tancar l'app sense cobertura i tornar-la a obrir
    // amb xarxa no dispara cap esdeveniment.
    drain()

    return () => {
      alive = false
      window.removeEventListener('online', wentOnline)
      window.clearInterval(timer)
    }
  }, [client])
}
