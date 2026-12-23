import comi from './Comi-crema.svg?inline'
import { env } from './env'

/** Camí desconegut o enllaç antic: cap a l'Inici. */
export const brand = {
  // El nom i els colors surten de l'entorn i de `tokens.css`, perquè una altra
  // associació pugui fer un fork. El nom no va mai escrit als fitxers d'idioma.
  logo: env.appLogo === 'comi' ? { src: comi, width: 664, height: 510, ink: 608 } : null,
  name: env.appName,
  shortName: env.appShortName,
  description: env.appDescription,
  tagline: env.appTagline,
  /**
   * El responsable del tractament, per a la política de privadesa. Surt de l'entorn perquè es pugui
   * fer un fork. Si un camp és buit, la pantalla ho ha de dir.
   */
  legal: {
    entity: env.legalEntity,
    taxId: env.legalTaxId,
    address: env.legalAddress,
    contact: env.legalContact,
  },
} as const
