import { registerSW } from 'virtual:pwa-register'

import { keepWhatCameFirst } from './firstControl'

const UPDATE_INTERVAL_MS = 60 * 60 * 1000

/**
 * S'activa quan la pestanya torna al primer pla, quan la xarxa torna, i una
 * vegada per hora.
 *
 * El service worker és només la meitat del problema de caducitat. «Algú amb
 * l'app oberta des d'ahir» és un estat de React caducat, no una memòria cau
 * caducada: el worker mai no hi entra. Les pantalles que mostren contingut
 * limitat per revelació s'hi subscriuen i tornen a demanar dades, així que el
 * comptador no obliga a tancar i tornar a obrir l'app.
 */
export const appRevalidate = new EventTarget()
export const APP_REVALIDATE = 'app:revalidate'

export function setupPwa(): void {
  const emit = (): void => {
    appRevalidate.dispatchEvent(new Event(APP_REVALIDATE))
  }

  if ('serviceWorker' in navigator) {
    keepWhatCameFirst({
      container: navigator.serviceWorker,
      loaded: () => performance.getEntriesByType('resource'),
      // Sense `disconnect`: a partir del control tot el que acaba és posterior
      // i es descarta, i el que encara no ha acabat pot trigar el que vulgui.
      later: (listener) => {
        new PerformanceObserver((list) => {
          listener(list.getEntries())
        }).observe({ type: 'resource' })
      },
      now: () => performance.now(),
      origin: location.origin,
      fetch: (url) => fetch(url),
    })
  }

  registerSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      if (!registration) return

      const check = (): void => {
        if (navigator.onLine) void registration.update()
      }

      setInterval(check, UPDATE_INTERVAL_MS)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          check()
          emit()
        }
      })
      window.addEventListener('online', emit)
    },
  })
}
