import i18next, { type i18n as I18n, type ResourceKey } from 'i18next'

import { SUPPORTED_LOCALES } from './locales'

/**
 * Les cadenes de junta van a part (`build/localeSplit.ts`); les de la porta no. Una
 * promesa per idioma per a `use()`. Una fallada s'oblida després de mostrar-se: abans,
 * React hi tornaria sense parar.
 */

/** Vuit segons: és una pantalla que algú ha triat obrir i després ve un missatge. */
export const JUNTA_TIMEOUT_MS = 8000

export class JuntaStringsUnavailable extends Error {
  constructor(language: string, cause: unknown) {
    super(`junta strings for ${language} did not arrive`, { cause })
    this.name = 'JuntaStringsUnavailable'
  }
}

export type JuntaLoaders = Readonly<Record<string, (() => Promise<ResourceKey>) | undefined>>

export interface JuntaStrings {
  (i18n: Pick<I18n, 'addResourceBundle'>, language: string): Promise<void>
  /** Permet tornar a demanar els idiomes que han fallat. */
  readonly forgetFailures: () => void
}

export function juntaStringsFrom(
  loaders: JuntaLoaders,
  timeoutMs: number = JUNTA_TIMEOUT_MS,
): JuntaStrings {
  const loading = new Map<string, Promise<void>>()
  const failed = new Set<string>()

  const fetchFor = (
    i18n: Pick<I18n, 'addResourceBundle'>,
    language: string,
    load: () => Promise<ResourceKey>,
  ) => {
    // Fons, perquè quedi al costat de les claus `junta.` que el paquet ja portava
    // en lloc de substituir-les. També quan arriba després del temps límit: la
    // pantalla següent la troba allà.
    const arrival = load().then((strings) => {
      i18n.addResourceBundle(language, 'translation', strings, true, true)
    })
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`timed out after ${String(timeoutMs)} ms`))
      }, timeoutMs)
    })
    return Promise.race([arrival, timeout]).then(
      () => {
        clearTimeout(timer)
      },
      (error: unknown) => {
        clearTimeout(timer)
        failed.add(language)
        throw new JuntaStringsUnavailable(language, error)
      },
    )
  }

  const strings = (i18n: Pick<I18n, 'addResourceBundle'>, language: string) => {
    const known = loading.get(language)
    if (known !== undefined) return known
    const load = loaders[language]
    const promise = load === undefined ? Promise.resolve() : fetchFor(i18n, language, load)
    loading.set(language, promise)
    return promise
  }
  const forgetFailures = () => {
    for (const language of failed) loading.delete(language)
    failed.clear()
  }
  return Object.assign(strings, { forgetFailures })
}

const pieces = import.meta.glob<ResourceKey>('./locales/*.json', {
  query: '?junta',
  import: 'default',
})

export const juntaStrings = juntaStringsFrom(
  Object.fromEntries(
    SUPPORTED_LOCALES.map((locale) => [locale, pieces[`./locales/${locale}.json`]]),
  ),
)

/**
 * Es demanen per avançat perquè les pantalles precarregades funcionin sense cobertura.
 * Aquí una fallada s'oblida de seguida.
 */
export function preloadJuntaStrings(): Promise<void> {
  if (!i18next.isInitialized) return Promise.resolve()
  return juntaStrings(i18next, i18next.resolvedLanguage ?? i18next.language).catch(
    (error: unknown) => {
      juntaStrings.forgetFailures()
      throw error
    },
  )
}
