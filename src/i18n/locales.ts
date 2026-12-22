import type { DetectorOptions } from 'i18next-browser-languagedetector'

import { env } from '@/config/env'

export const SUPPORTED_LOCALES = ['ca', 'es', 'en'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]

/**
 * A què recorre una primera visita quan l'idioma del telèfon no és cap dels
 * tres, i a què recorre qualsevol cadena que falti. Era un `'ca'` literal
 * mentre `.env.example` i el README ja oferien la variable, així que una
 * bifurcació que la fixava canviava el manifest i res a la pantalla. Un valor
 * que no és cap dels tres s'ignora en lloc de confiar-hi.
 */
export const DEFAULT_LOCALE: Locale = isLocale(env.defaultLocale) ? env.defaultLocale : 'ca'

/** L'únic idioma que viatja dins del paquet; vegeu `i18n/index.ts`. */
export const BUNDLED_LOCALE: Locale = 'ca'

/**
 * A què recorre i18next, en ordre: el per defecte configurat, i l'idioma del
 * paquet al final. Amb un per defecte que no és el català i que no es pot
 * descarregar, una cadena que acabés en ell acabaria en res, i la pantalla
 * mostraria claus en brut.
 */
export function fallbackLocales(defaultLocale: Locale): Locale[] {
  return [...new Set([defaultLocale, BUNDLED_LOCALE])]
}
export const LOCALE_STORAGE_KEY = 'comi.locale'

/**
 * D'on surt l'idioma en arrencar, i on es guarda una elecció.
 *
 * Primer localStorage, després el navegador. El brief diu «detecta l'idioma
 * del navegador, guarda l'elecció», però les dues coses no poden valer en
 * aquest ordre: el detector retorna la primera font que dona un idioma
 * suportat, i `navigator` sempre en dona un. Amb navigator primer, el valor
 * guardat s'escriu a cada canvi i mai no es llegeix, i el selector d'idioma
 * sembla que no fa res després de recarregar. Aquest ordre és el que el
 * requisit descriu de debò: recórrer a l'idioma del telèfon en una primera
 * visita, i recordar una elecció explícita després.
 *
 * NOMÉS CODIS CURTS. El navegador diu `es-ES`, i i18next guarda el que li
 * donen com a `i18n.language` i ho escriu tal qual a `comi.locale`. Les
 * cadenes que llegeix són `es` de totes maneres, però l'idioma demanat era
 * aleshores un nom que cap tros té, i un `es` tardà no es reconeixia
 * (`late.ts`). Tallat aquí, un tag guardat abans per una versió anterior es
 * repara a l'arrencada següent.
 */
export const DETECTION = {
  order: ['localStorage', 'navigator'],
  caches: ['localStorage'],
  lookupLocalStorage: LOCALE_STORAGE_KEY,
  convertDetectedLanguage: (tag: string) => tag.split(/[-_]/)[0]?.toLowerCase() ?? tag,
} satisfies DetectorOptions

/**
 * Tags BCP-47 per a Intl. `en-GB` i no `en-US`: rellotge de 24 hores i dates
 * amb el dia primer, que és el que espera llegir algú de Mataró encara que
 * tingui l'app en anglès.
 */
export const INTL_LOCALE: Record<Locale, string> = {
  ca: 'ca-ES',
  es: 'es-ES',
  en: 'en-GB',
}

export function isLocale(value: string): value is Locale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(value)
}

/**
 * i18next informa de l'idioma resolt com una cadena simple, i pot ser
 * undefined abans que la inicialització acabi. Tot el que formata dates
 * necessita un Locale, així que la concreció es fa aquí una vegada i no a
 * cada crida.
 */
export function toLocale(value: string | undefined): Locale {
  return value !== undefined && isLocale(value) ? value : DEFAULT_LOCALE
}
