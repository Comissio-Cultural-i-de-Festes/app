import { type RefObject, useEffect, useSyncExternalStore } from 'react'

/**
 * De quins plans es veuen ara les tires. Si es veuen, una fallada la diuen elles; si no,
 * la diu `RespostaPerduda`. I la que ja s'ha vist en un lloc no es repeteix a l'altre.
 */

let aLaVista: readonly string[] = []
const vistes = new Set<number>()
const oients = new Set<() => void>()

function canvia(next: readonly string[]): void {
  aLaVista = next
  for (const o of oients) o()
}

export function useALaVista(): readonly string[] {
  return useSyncExternalStore(
    (o) => {
      oients.add(o)
      return () => oients.delete(o)
    },
    () => aLaVista,
  )
}

export const jaVista = (id: number): boolean => vistes.has(id)

/** Apunta que les tires d'aquest pla es veuen, mentre `ref` és dins de la finestra. */
export function useEsVeu(
  ref: RefObject<Element | null>,
  eventId: string,
  enabled: boolean,
): boolean {
  useEffect(() => {
    const node = ref.current
    if (node === null || !enabled) return
    let hiEs = false
    const posa = (v: boolean) => {
      if (v === hiEs) return
      hiEs = v
      if (v) canvia([...aLaVista, eventId])
      else {
        const i = aLaVista.indexOf(eventId)
        canvia(aLaVista.filter((_, j) => j !== i))
      }
    }
    if (typeof IntersectionObserver === 'undefined') {
      posa(true)
      return () => {
        posa(false)
      }
    }
    const observer = new IntersectionObserver((entries) => {
      posa(entries.at(-1)?.isIntersecting ?? false)
    })
    observer.observe(node)
    return () => {
      observer.disconnect()
      posa(false)
    }
  }, [ref, eventId, enabled])
  return useALaVista().includes(eventId)
}

export function marcaVista(id: number): void {
  vistes.add(id)
}
