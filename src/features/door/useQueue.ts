import { useCallback, useEffect, useRef, useState } from 'react'

import { type QueuedScan, onReconnect, pending, usable } from '@/lib/queue'

import { type Settled, flushQueue, onSettled } from './api'

/**
 * Compartit amb l'alta pel nom, perquè la cua també es buidi en una nit sense escàner.
 */
export interface QueueState {
  /** Esperant per ser enviat. */
  readonly queued: number
  /** Apartats, sense esperar res: algú els ha de mirar. Vegeu `Held`. */
  readonly held: readonly QueuedScan[]
  /**
   * Si aquest mòbil pot escriure la cua. Fals vol dir que un escaneig sense
   * senyal no va enlloc, i la junta ho ha de saber abans del primer.
   */
  readonly usable: boolean
  readonly online: boolean
  readonly refresh: () => void
}

const RETRY_MS = 20_000

export function useQueue(): QueueState {
  const [rows, setRows] = useState<{ queued: number; held: readonly QueuedScan[] }>({
    queued: 0,
    held: [],
  })
  const [canWrite, setCanWrite] = useState(true)
  const [online, setOnline] = useState(() => navigator.onLine)

  // Les files i no `count()`: les retingudes són a la mateixa taula però no
  // esperen res, així que un sol número les comptaria com a en cua.
  const refresh = useCallback(() => {
    void pending().then((all) => {
      const held = all.filter((row) => row.held !== undefined)
      setRows({ queued: all.length - held.length, held })
    })
    void usable().then(setCanWrite)
  }, [])

  // Refresca quan la base s'obre tard i després de cada resposta: també buida
  // `useScanDrain`.
  useEffect(() => {
    refresh()
    const offs = [onReconnect(refresh), onSettled(refresh)]
    return () => {
      for (const off of offs) off()
    }
  }, [refresh])

  useEffect(() => {
    const drain = () => {
      void flushQueue().then(refresh)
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
    // `online` es dispara en un canvi, no en una recuperació que el navegador no
    // ha notat (un portal captiu, un túnel), així que hi ha una consulta lenta
    // al darrere.
    const timer = window.setInterval(() => {
      if (navigator.onLine) drain()
    }, RETRY_MS)

    return () => {
      window.removeEventListener('online', wentOnline)
      window.removeEventListener('offline', wentOffline)
      window.clearInterval(timer)
    }
  }, [refresh])

  return { ...rows, usable: canWrite, online, refresh }
}

/**
 * Avisa totes les pantalles muntades, les hagi enviat qui sigui. La ref evita
 * resubscriure a cada render.
 */
export function useSettled(handler: (answer: Settled) => void): void {
  const latest = useRef(handler)
  useEffect(() => {
    latest.current = handler
  })
  useEffect(
    () =>
      onSettled((answer) => {
        latest.current(answer)
      }),
    [],
  )
}

/**
 * La cua que no es pot escriure va primer: cap escaneig sense senyal s'enviarà.
 * Aquestes dues claus no són plurals.
 */
export function queueNotice(
  state: QueueState,
): { readonly key: string; readonly params: { count?: number } } | null {
  if (!state.usable) {
    return { key: state.online ? 'door.noQueue' : 'door.noQueueOffline', params: {} }
  }
  if (state.queued === 0 && state.online) return null
  return {
    key: state.online ? 'door.queued' : 'door.queuedOffline',
    params: { count: state.queued },
  }
}
