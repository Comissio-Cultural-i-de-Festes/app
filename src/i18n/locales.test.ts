import i18next from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DETECTION, LOCALE_STORAGE_KEY, SUPPORTED_LOCALES, fallbackLocales } from './locales'

/**
 * La cadena de reserva acaba sempre en l'idioma que és al paquet, així que un
 * per defecte que no es pot descarregar encara deixa paraules en pantalla i
 * no claus.
 */
describe('fallbackLocales', () => {
  it('is just Catalan when Catalan is the default', () => {
    expect(fallbackLocales('ca')).toEqual(['ca'])
  })

  it('ends in Catalan when the default is another language', () => {
    expect(fallbackLocales('es')).toEqual(['es', 'ca'])
    expect(fallbackLocales('en')).toEqual(['en', 'ca'])
  })
})

/**
 * Què guarda el detector és el que el backend pot carregar: `es`, mai el
 * `es-ES` del navegador. Un tag llarg a `comi.locale` es llegia com l'idioma
 * demanat, i el tros que arribava tard després no es reconeixia com a tal.
 */
describe('DETECTION', () => {
  const phone = async () => {
    const instance = i18next.createInstance()
    await instance.use(LanguageDetector).init({
      detection: DETECTION,
      resources: { ca: { translation: {} } },
      partialBundledLanguages: true,
      supportedLngs: [...SUPPORTED_LOCALES],
      fallbackLng: ['ca'],
      load: 'languageOnly',
      nonExplicitSupportedLngs: true,
    })
    return instance
  }

  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('turns the browser’s es-ES into es, and stores es', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['es-ES'])
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('es-ES')

    const i18n = await phone()

    expect(i18n.language).toBe('es')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('es')
  })

  it('repairs an en-GB stored before, and keeps a stored choice over the browser', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'en-GB')
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['es-ES'])

    const i18n = await phone()

    expect(i18n.language).toBe('en')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en')
  })
})
