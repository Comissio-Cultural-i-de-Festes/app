import { useSyncExternalStore } from 'react'

/**
 * L'hora compartida. Avança cada minut i en tornar a primer pla, perquè una app instal·lada no es
 * recarrega.
 */
const MINUTE = 60_000

let ara = Date.now()
let rellotge: number | null = null
const oients = new Set<() => void>()

function posaEnHora(): void {
  ara = Date.now()
  for (const o of oients) o()
}

function torna(): void {
  if (document.visibilityState === 'visible') posaEnHora()
}

function escolta(oient: () => void): () => void {
  oients.add(oient)
  if (rellotge === null) {
    rellotge = window.setInterval(posaEnHora, MINUTE)
    document.addEventListener('visibilitychange', torna)
    window.addEventListener('focus', torna)
    window.addEventListener('pageshow', torna)
  }
  return () => {
    oients.delete(oient)
    if (oients.size > 0 || rellotge === null) return
    window.clearInterval(rellotge)
    rellotge = null
    document.removeEventListener('visibilitychange', torna)
    window.removeEventListener('focus', torna)
    window.removeEventListener('pageshow', torna)
  }
}

/** Sense ningú que l'escolti s'ha quedat aturada: la primera lectura la posa en hora. */
function llegeix(): number {
  if (rellotge === null && Math.abs(Date.now() - ara) > 1_000) ara = Date.now()
  return ara
}

export function useNow(): number {
  return useSyncExternalStore(escolta, llegeix)
}
