import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { invalidateData } from '@/lib/signedQuery'

import { flushCheckins } from './api'

/**
 * Buida la cua de fitxatges des de l'arrel, perquè després de fitxar ningú torna a la pantalla. A
 * més d'`online` hi ha un interval: en un túnel o portal captiu l'esdeveniment no salta.
 */

const RETRY_MS = 20_000

export function useCheckinQueue(): void {
  const client = useQueryClient()

  useEffect(() => {
    let alive = true

    const drain = () => {
      void flushCheckins().then((sent) => {
        // Només quan de debò ha entrat alguna cosa: refrescar-ho tot a cada
        // batec de vint segons seria una petició que ningú ha demanat.
        if (!alive || sent === 0) return
        void invalidateData(client)
      })
    }

    const wentOnline = () => {
      drain()
    }
    window.addEventListener('online', wentOnline)
    const timer = window.setInterval(() => {
      if (navigator.onLine) drain()
    }, RETRY_MS)

    // I un cop en carregar: el cas normal és tancar l'app sense cobertura i
    // tornar-la a obrir amb xarxa, que no dispara cap esdeveniment.
    drain()

    return () => {
      alive = false
      window.removeEventListener('online', wentOnline)
      window.clearInterval(timer)
    }
  }, [client])
}
