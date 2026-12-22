import i18n, { type ResourceKey } from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'

import { lazyLocales } from './backend'
import { adoptLateLocale } from './late'
import ca from './locales/ca.json?app'
import {
  BUNDLED_LOCALE,
  DEFAULT_LOCALE,
  DETECTION,
  SUPPORTED_LOCALES,
  fallbackLocales,
} from './locales'

/**
 * El català va al paquet; castellà i anglès, a trossos (`build/precache.ts`). Qui els
 * ha triat suspèn fins que arriben (`backend.ts`).
 */
const chunks = import.meta.glob<ResourceKey>('./locales/*.json', {
  query: '?app',
  import: 'default',
})

/**
 * Quatre segons: prou per a un fitxer de 30 KiB en un 4G dolent, i prou curt
 * perquè algú que mira una pantalla buida no hagi renunciat encara a l'app.
 */
const LOCALE_TIMEOUT_MS = 4000

const backend = lazyLocales({
  loaders: Object.fromEntries(
    SUPPORTED_LOCALES.map((locale) => [locale, chunks[`./locales/${locale}.json`]]),
  ),
  timeoutMs: LOCALE_TIMEOUT_MS,
  onLate: (language, resources) => {
    adoptLateLocale(i18n, language, resources)
  },
  reload: () => {
    window.location.reload()
  },
})

void i18n
  .use(backend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: { [BUNDLED_LOCALE]: { translation: ca } },
    // Sense això, donar-li a i18next qualsevol recurs vol dir «aquests són tots»,
    // i el backend mai no es demana l'espanyol ni l'anglès.
    partialBundledLanguages: true,
    supportedLngs: [...SUPPORTED_LOCALES],
    fallbackLng: fallbackLocales(DEFAULT_LOCALE),
    load: 'languageOnly', // ca-ES resolves to ca
    nonExplicitSupportedLngs: true,
    detection: DETECTION,
    interpolation: { escapeValue: false }, // React escapes already
    returnNull: false,
    returnEmptyString: false,
  })

/**
 * Mantén `<html lang>` sincronitzat. Governa la separació en síl·labes (de la
 * qual depenen els botons CTA per tallar les etiquetes llargues en català), la
 * pronunciació del lector de pantalla i l'oferta del navegador de traduir la
 * pàgina.
 */
function syncHtmlLang(lng: string): void {
  if (typeof document !== 'undefined') document.documentElement.lang = lng
}

// L'idioma que es veu, no el demanat: quan un idioma triat no s'ha pogut
// baixar, la pàgina és en el de reserva, i `lang` ho ha de dir.
const syncResolved = (): void => {
  syncHtmlLang(i18n.resolvedLanguage ?? DEFAULT_LOCALE)
}
syncResolved()
i18n.on('languageChanged', syncResolved)

export default i18n
