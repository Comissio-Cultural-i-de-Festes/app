import { useEffect } from 'react'

/**
 * La pantalla no s'apaga mentre s'escaneja. El sistema deixa anar el bloqueig
 * quan la pestanya s'amaga, així que es torna a demanar en tornar.
 */
export function useWakeLock(): void {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    let cancelled = false
    const request = () => {
      if (document.visibilityState !== 'visible') return
      void navigator.wakeLock?.request('screen').then(
        (sentinel) => {
          if (cancelled) void sentinel.release()
          else lock = sentinel
        },
        () => {
          /* denegat. Res no en depèn. */
        },
      )
    }
    request()
    document.addEventListener('visibilitychange', request)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [])
}
