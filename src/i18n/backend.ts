import type { BackendModule, ResourceKey } from 'i18next'

import { isMissingChunk } from '@/features/shell/missingChunk'

/**
 * Fins que arriba l'idioma no es pinta res: si es penja o el tros no hi és, cal la
 * llengua de reserva. Amb xarxa, una sola recàrrega per sessió.
 */

const RELOADED = 'comi.locale.reloaded'

export interface LazyLocaleOptions {
  /** Un carregador per cada llengua que no viatja al paquet. */
  readonly loaders: Readonly<Record<string, (() => Promise<ResourceKey>) | undefined>>
  readonly timeoutMs: number
  readonly onLate: (language: string, resources: ResourceKey) => void
  readonly reload: () => void
}

function reloadOnce(reload: () => void): boolean {
  try {
    if (sessionStorage.getItem(RELOADED) !== null) return false
    sessionStorage.setItem(RELOADED, '1')
  } catch {
    // Sense emmagatzematge no hi ha manera de saber que ja ha passat una vegada, i
    // una recàrrega que potser entra en bucle és pitjor que la llengua de reserva.
    return false
  }
  reload()
  return true
}

export function lazyLocales({
  loaders,
  timeoutMs,
  onLate,
  reload,
}: LazyLocaleOptions): BackendModule {
  return {
    type: 'backend',
    init: () => undefined,
    read(language, _namespace, callback) {
      const load = loaders[language]
      if (load === undefined) {
        callback(new Error(`no locale ${language}`), false)
        return
      }

      let settled = false
      const timer = setTimeout(() => {
        settled = true
        callback(new Error(`locale ${language} timed out`), false)
      }, timeoutMs)

      load().then(
        (resources) => {
          clearTimeout(timer)
          if (settled) {
            onLate(language, resources)
            return
          }
          settled = true
          callback(null, resources)
        },
        (error: unknown) => {
          clearTimeout(timer)
          if (settled) return
          settled = true
          if (isMissingChunk(error) && navigator.onLine && reloadOnce(reload)) return
          callback(error instanceof Error ? error : new Error(String(error)), false)
        },
      )
    },
  }
}
