import type { BackendModule, ResourceKey } from 'i18next'

import { isMissingChunk } from '@/features/shell/missingChunk'

/**
 * Com arriba a l'app una llengua que no és al paquet, i què passa quan no arriba.
 *
 * Fins que la llengua arriba, l'app no dibuixa res més que el seu fons, així que
 * cada manera de no arribar ha d'acabar en algun lloc:
 *
 * - ES PENJA. Una wifi saturada no fa fallar una petició, simplement no la
 *   contesta mai, i la primera visita d'algú amb el mòbil en castellà es
 *   quedaria en una pantalla en blanc mentre el navegador esperi. Després de
 *   `timeoutMs`, i18next rep l'avís que ha fallat i es mostra la llengua de
 *   reserva. Si el fitxer arriba més tard de tot, `onLate` el lliura i la
 *   pantalla canvia: uns quants segons en català valen més que res en cap
 *   altra.
 * - EL TROS HA DESAPAREGUT. Una pestanya que era oberta durant un desplegament
 *   demana el nom de fitxer antic, que ja no existeix enlloc. Amb connexió,
 *   recarregar és la solució (la pàgina nova demana el nom nou), així que es
 *   recarrega, una vegada per sessió, com ho fa l'`ErrorBoundary` per a les
 *   pantalles. Sense connexió la recàrrega no portaria res, i es mostra la
 *   llengua de reserva.
 * - QUALSEVOL ALTRA COSA falla cap a la llengua de reserva de seguida.
 *
 * Té el seu propi fitxer en lloc d'anar en línia dins de `index.ts`, perquè els
 * temps es puguin provar sense una xarxa real ni un build real.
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
