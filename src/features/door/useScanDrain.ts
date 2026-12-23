import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { pending, setQueueJunta } from '@/lib/queue'
import { invalidateData } from '@/lib/signedQuery'

import { flushQueue } from './api'

/**
 * Buida la cua des de l'arrel, encara que ningú torni a l'escàner. `junta` diu si es
 * poden enviar els escaneigs de la junta. `flushQueue` ja evita buidatges dobles.
 */

const RETRY_MS = 20_000

export function useScanDrain(junta: boolean): void {
  const client = useQueryClient()

  useEffect(() => {
    let alive = true
    setQueueJunta(junta)

    const drain = async (): Promise<void> => {
      if ((await pending()).length === 0) return
      const { sent } = await flushQueue()
      // L'escàner i l'alta ja refresquen la llista a cada resposta, i la resta no es
      // veu des d'allà, on la cobertura va justa.
      const atDoor = /^\/junta\/(?:escaner|alta)\//.test(window.location.pathname)
      if (alive && sent > 0) await invalidateData(client, !atDoor)
    }
    const wentOnline = () => {
      void drain()
    }

    window.addEventListener('online', wentOnline)
    const timer = window.setInterval(() => {
      if (navigator.onLine) void drain()
    }, RETRY_MS)

    // I un cop en carregar: tancar l'app a la porta i tornar-la a obrir a casa
    // no dispara cap esdeveniment.
    void drain()

    return () => {
      alive = false
      window.removeEventListener('online', wentOnline)
      window.clearInterval(timer)
    }
  }, [client, junta])
}
