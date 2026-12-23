import type { DetectorOptions } from 'i18next-browser-languagedetector'

import { env } from '@/config/env'

export const SUPPORTED_LOCALES = ['ca', 'es', 'en'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]

/**
 * Llengua per defecte de `VITE_DEFAULT_LOCALE`; un valor que no és cap dels tres
 * s’ignora.
 */
export const DEFAULT_LOCALE: Locale = isLocale(env.defaultLocale) ? env.defaultLocale : 'ca'

/** L'únic idioma que viatja dins del paquet; vegeu `i18n/index.ts`. */
export const BUNDLED_LOCALE: Locale = 'ca'

/** El configurat i, al final, el del paquet, que sempre hi és. */
export function fallbackLocales(defaultLocale: Locale): Locale[] {
  return [...new Set([defaultLocale, BUNDLED_LOCALE])]
}
export const LOCALE_STORAGE_KEY = 'comi.locale'

/**
 * Primer localStorage i després el navegador, que sempre en dona un. Només codis curts,
 * perquè `es-ES` no coincidia amb cap tros.
 */
export const DETECTION = {
  order: ['localStorage', 'navigator'],
  caches: ['localStorage'],
  lookupLocalStorage: LOCALE_STORAGE_KEY,
  convertDetectedLanguage: (tag: string) => tag.split(/[-_]/)[0]?.toLowerCase() ?? tag,
} satisfies DetectorOptions

/** `en-GB`: rellotge de 24 hores i el dia primer. */
export const INTL_LOCALE: Record<Locale, string> = {
  ca: 'ca-ES',
  es: 'es-ES',
  en: 'en-GB',
}

export function isLocale(value: string): value is Locale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(value)
}

export function toLocale(value: string | undefined): Locale {
  return value !== undefined && isLocale(value) ? value : DEFAULT_LOCALE
}
