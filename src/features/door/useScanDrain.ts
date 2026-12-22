import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { pending, setQueueJunta } from '@/lib/queue'
import { invalidateData } from '@/lib/signedQuery'

import { flushQueue } from './api'

/**
 * Enviar els escanejos pendents, encara que ningú torni a obrir l'escàner.
 *
 * A L'ARREL, com els fitxatges (`useCheckinQueue`) i pel mateix motiu. La cua
 * només es buidava amb l'escàner o l'alta pel nom oberts: s'escanejava una nit
 * sense cobertura, es tornava al rebedor, es guardava el mòbil, i l'endemà a
 * casa amb wifi no sortia res fins que algú tornava a entrar en una porta que
 * ja s'havia acabat. Mentrestant faltaven les assistències i els punts de tota
 * aquella gent, i enlloc es deia.
 *
 * Per a un soci no costa res: mirar si la cua és buida és una lectura al mòbil.
 * Els que hi hagi deixat algú de la junta no els veu, i esperen: per això aquí es
 * diu si qui mira n'és, i es torna a buidar quan se sap.
 *
 * Els dos camins poden coincidir —l'escàner obert també buida— i no passa res:
 * `flushQueue` en fa un de sol a la vegada i qui arriba segon rep la resposta
 * del primer.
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
