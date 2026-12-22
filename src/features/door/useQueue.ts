import { useCallback, useEffect, useRef, useState } from 'react'

import { type QueuedScan, onReconnect, pending, usable } from '@/lib/queue'

import { type Settled, flushQueue, onSettled } from './api'

/**
 * Quants escaneigs queden encara pendents d'enviar.
 *
 * Es comparteix entre les dues pantalles de la porta en lloc de viure a
 * l'escàner, perquè una nit es pot fer tota des de la llista manual (una
 * bateria morta, un QR que no es llegeix), i una cua que només es buida en
 * una pantalla que ningú no ha obert és una cua que mai no es buida.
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

  // Una obertura que va respondre després del termini, o quan una pestanya més
  // antiga va deixar anar. Sense això, «no es pot desar la cua» quedava visible
  // sobre una cua que funciona. I cada resposta, perquè el buidatge no és sempre
  // d'aquest hook: l'arrel també n'executa un (`useScanDrain`), i el comptador
  // ha de seguir-lo.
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
 * Sent la resposta a un escaneig que només estava «desat» quan es va fer.
 *
 * Sigui quina pantalla hagi executat el buidatge, s'avisa a totes les que
 * estan muntades: la fila que deia «desat, quan hi hagi senyal s'enviarà» no
 * és necessàriament a la pantalla que la va enviar. El handler es llegeix a
 * través d'una ref perquè una pantalla pugui passar una closure nova a cada
 * render sense tornar a subscriure's.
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
 * La línia al costat del comptador de les dues pantalles de la porta, o null
 * quan tot va bé.
 *
 * Una cua que no es pot escriure va primer, digui el que digui el comptador:
 * «0 a la cua, sense xarxa» sembla una porta que s'ho apanya, i sense cua és
 * una porta on cada escaneig no va enlloc. Aquestes dues claus no reben cap
 * comptador: no són plurals, i passar-ne un faria que i18next busqués `_one`.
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
