import type { i18n as I18n, ResourceKey } from 'i18next'

/**
 * Un idioma que ha arribat després del temps límit, i la pantalla que hi canvia.
 *
 * Per aleshores i18next ja s'hi ha rendit i l'idioma de reserva és en pantalla
 * (`backend.ts`). Les cadenes van al magatzem, i demanar un altre cop el mateix
 * idioma no descarrega res, però dispara `languageChanged`, que fa que cada
 * `useTranslation` es redibuixi.
 *
 * QUIN IDIOMA ÉS «EL MATEIX». Abans era `i18n.language === language`, i un
 * telèfon en castellà mai no hi coincidia: `i18n.language` és el que es va
 * demanar, el `es-ES` del navegador, mentre que el tros que arriba és `es`.
 * Les cadenes es guardaven i res no es redibuixava, així que el telèfon es
 * quedava en català durant tota la sessió. `i18n.languages` és la cadena que
 * i18next llegeix de fet, ja reduïda a `es` i a les seves alternatives de
 * reserva, així que aquí es busca l'arribada. El detector ara també dona
 * codis curts (`locales.ts`); això no en depèn.
 */
export function adoptLateLocale(
  i18n: Pick<I18n, 'addResourceBundle' | 'language' | 'languages' | 'changeLanguage'>,
  language: string,
  resources: ResourceKey,
): void {
  i18n.addResourceBundle(language, 'translation', resources, true, true)
  if (i18n.languages.includes(language)) void i18n.changeLanguage(i18n.language)
}
