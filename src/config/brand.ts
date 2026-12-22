import comi from './Comi-crema.svg?inline'
import { env } from './env'

/**
 * La identitat de l'associació, resolta des de la configuració.
 *
 * Res d'aquesta app està fixat a una sola associació: el nom arriba des de
 * l'entorn i els colors des del bloc BRAND de styles/tokens.css. Una altra
 * associació de campus fa un fork del repo, canvia aquestes dues coses i les
 * icones de public/, i res més.
 *
 * El nom no s'ha d'escriure mai en un fitxer de traduccions. S'interpola:
 *   t('home.welcome', { association: brand.name })
 */
export const brand = {
  // El viewBox original inclou 28 unitats a cada costat de la tinta.
  logo: env.appLogo === 'comi' ? { src: comi, width: 664, height: 510, ink: 608 } : null,
  name: env.appName,
  shortName: env.appShortName,
  description: env.appDescription,
  tagline: env.appTagline,
  /**
   * Qui respon de les dades, i on se li escriu.
   *
   * Ho demana la política de privadesa: un text que no diu qui és el
   * responsable del tractament no serveix de res. Viu aquí i no a les
   * traduccions pel mateix motiu que el nom —una altra associació ha de poder
   * bifurcar el repositori— i perquè `i18n-parity` rebutja el nom d'aquesta
   * dins de qualsevol fitxer de locale.
   *
   * Qualsevol d'aquests pot ser buit, i la pantalla ho ha de dir en lloc
   * d'amagar-ho: una política amb un forat visible és honesta, i una que se
   * salta la línia fa pensar que no hi havia res a dir.
   */
  legal: {
    entity: env.legalEntity,
    taxId: env.legalTaxId,
    address: env.legalAddress,
    contact: env.legalContact,
  },
} as const
