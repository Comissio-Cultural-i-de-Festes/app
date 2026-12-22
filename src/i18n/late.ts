import type { i18n as I18n, ResourceKey } from 'i18next'

/**
 * Es busca a `i18n.languages` i no a `i18n.language`, que pot ser `es-ES` mentre el
 * tros és `es`.
 */
export function adoptLateLocale(
  i18n: Pick<I18n, 'addResourceBundle' | 'language' | 'languages' | 'changeLanguage'>,
  language: string,
  resources: ResourceKey,
): void {
  i18n.addResourceBundle(language, 'translation', resources, true, true)
  if (i18n.languages.includes(language)) void i18n.changeLanguage(i18n.language)
}
