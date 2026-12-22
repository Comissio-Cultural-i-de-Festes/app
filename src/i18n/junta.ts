import i18next, { type i18n as I18n, type ResourceKey } from 'i18next'

import { SUPPORTED_LOCALES } from './locales'

/**
 * Les cadenes de les pantalles de l'escriptori de la junta, que es carreguen
 * quan algú n'obre una.
 *
 * No són al paquet amb la resta del català, ni als trossos de l'espanyol i
 * l'anglès: tots els socis les descarregaven i cap no les llegeix. Què es
 * queda i què ve d'aquí ho decideix la compilació, a `build/localeSplit.ts`;
 * les cadenes que usa la porta no són aquí, perquè la porta ha d'obrir-se
 * sense cobertura després de qualsevol desplegament.
 *
 * Una promesa per idioma, que es manté, perquè `use()` veu la mateixa en cada
 * render i una segona pantalla no torna a descarregar.
 *
 * COM FALLA. Cada manera de no arribar acaba com un `JuntaStringsUnavailable`,
 * que `JuntaScreenBoundary` converteix en «aquesta pantalla necessita
 * connexió»:
 *
 * - SENSE COBERTURA. El tros no és a la memòria cau del service worker i la
 *   descàrrega falla.
 * - UN WIFI SENSE INTERNET. El telèfon està connectat, així que
 *   `navigator.onLine` diu que sí, i la descàrrega falla o no contesta mai.
 *   Abans, una fallada aquí es tractava com un tros que un desplegament
 *   havia esborrat: el límit de tota l'app tornava a carregar la pàgina i
 *   després anunciava una versió nova que no existia.
 * - ES PENJA. Passat `JUNTA_TIMEOUT_MS` es dona per perduda. Si arriba més
 *   tard, es guarda igualment, i la pantalla següent la té de seguida.
 *
 * Una fallada es guarda fins que el límit l'ha mostrat, i després s'oblida,
 * perquè la pantalla següent que algú obri torni a provar. Oblidar-la abans,
 * aquí, mai no va acabar sense cobertura: React torna a renderitzar una
 * pantalla suspesa quan la seva promesa s'assenta, el render en demanava una
 * de nova, aquesta també va fallar, i la pantalla mai no arribava a dir que
 * necessitava connexió.
 */

/**
 * Vuit segons, el doble del que té un idioma (`i18n/index.ts`). Aquell
 * aguanta una pantalla en blanc per a tothom; aquest aguanta l'espera d'una
 * pantalla que algú ha triat obrir, i el que ve després és un missatge, no la
 * pantalla. Uns deu KiB, així que en una connexió que funciona és prou llarg.
 */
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
 * Per avançat, per a l'idioma en pantalla. Tant perquè el service worker en
 * guardi una còpia com per a la velocitat: les pantalles de l'escriptori que
 * precarrega la porta s'obririen sense cobertura i després esperarien unes
 * cadenes que no arriben (`door/preload.ts`).
 *
 * Una fallada aquí s'oblida de seguida: no hi ha res en pantalla que la
 * mostri, i si es guardés, la primera pantalla de l'escriptori que s'obrís
 * més tard amb una bona connexió diria que n'hi cal una.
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
