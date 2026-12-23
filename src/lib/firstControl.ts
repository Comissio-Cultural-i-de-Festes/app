/**
 * A la primera visita, el que es baixa abans que el service worker mani no queda desat, i l'idioma
 * que no és a la precache (`build/precache.ts`) faltaria sense xarxa. Quan pren el control, es
 * torna a demanar tot `/assets/`, també el que encara estava baixant.
 */

/** Prou d'una entrada de `PerformanceResourceTiming`. */
export interface Resource {
  readonly name: string
  /** En el rellotge de `performance.now()`. */
  readonly startTime: number
}

/** El mateix criteri que les regles `chunks` i `wasm` de `vite.config.ts`. */
export function assetsToKeep(urls: Iterable<string>, origin: string): string[] {
  const keep = new Set<string>()
  for (const raw of urls) {
    let url: URL
    try {
      url = new URL(raw)
    } catch {
      continue
    }
    if (
      url.origin === origin &&
      url.pathname.startsWith('/assets/') &&
      /\.(?:js|css|wasm)$/.test(url.pathname)
    ) {
      keep.add(raw)
    }
  }
  return [...keep]
}

export interface FirstControl {
  /** `navigator.serviceWorker`, o el que en faci el paper a les proves. */
  readonly container: {
    readonly controller: object | null
    addEventListener(
      type: 'controllerchange',
      listener: () => void,
      options: AddEventListenerOptions,
    ): void
  }
  /** Els recursos que la pàgina ha acabat de carregar fins ara. */
  readonly loaded: () => readonly Resource[]
  /** Els que acabin d'aquí endavant, a mesura que acaben. */
  readonly later: (listener: (entries: readonly Resource[]) => void) => void
  readonly now: () => number
  readonly origin: string
  readonly fetch: (url: string) => Promise<unknown>
}

export function keepWhatCameFirst({
  container,
  loaded,
  later,
  now,
  origin,
  fetch,
}: FirstControl): void {
  if (container.controller !== null) return
  container.addEventListener(
    'controllerchange',
    () => {
      const control = now()
      const asked = new Set<string>()
      const ask = (entries: readonly Resource[]) => {
        const before = entries.filter((entry) => entry.startTime < control)
        const urls = assetsToKeep(
          before.map((entry) => entry.name),
          origin,
        )
        for (const url of urls) {
          if (asked.has(url)) continue
          asked.add(url)
          fetch(url).catch(() => undefined)
        }
      }
      ask(loaded())
      later(ask)
    },
    { once: true },
  )
}
