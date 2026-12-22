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
 * Un idioma viatja amb l'app; els altres dos es descarreguen quan algú els
 * llegeix de veritat.
 *
 * Els tres fitxers eren uns dos terços del JavaScript que un telèfon baixava
 * abans de poder dibuixar res, i cada persona en llegeix exactament un. La
 * majoria llegeix en català, així que el català és el del paquet. L'espanyol
 * i l'anglès esdevenen trossos propis, i també queden fora de la precàrrega:
 * un telèfon baixa el que llegeix, la primera vegada que el llegeix, i el
 * service worker el guarda des d'aleshores, així que una elecció feta una
 * vegada segueix funcionant sense cobertura. Per què, i què costa, és a
 * `build/precache.ts`.
 *
 * Català i no «el que digui VITE_DEFAULT_LOCALE». Un import estàtic no es pot
 * triar amb una variable d'entorn sense un alias de resolució a la configuració
 * de Vite, i un import dinàmic del per defecte afegiria un viatge més abans de
 * cada primer dibuix. Una bifurcació que per defecte usi un altre idioma
 * segueix funcionant: el seu per defecte arriba com a tros, igual que passa
 * amb l'elecció pròpia d'un soci.
 *
 * Qui ha triat un altre idioma espera que arribi en lloc de veure català
 * durant un moment: mentre no arriba, `useTranslation` se suspèn, i `App`
 * dibuixa el fons de l'app i una marca pulsant, sense text. Si no pot arribar,
 * es mostra l'idioma de reserva; quant pot durar l'espera, i què passa amb un
 * tros que un desplegament ha esborrat, és a `backend.ts`.
 *
 * `?app` és cada idioma sense les pantalles de l'escriptori de la junta: les
 * seves cadenes vénen amb aquelles pantalles, des de `junta.ts`. On passa la
 * línia és a `build/localeSplit.ts`.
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
