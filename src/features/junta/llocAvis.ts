import { createContext } from 'react'

/**
 * On es pinta el formulari d'avís quan el demana la fitxa. `AvisForm` viu dins del
 * bloc d'avisos, però el botó que l'obre és a dalt. `undefined`: al seu lloc.
 */
export const LlocAvis = createContext<HTMLElement | null | undefined>(undefined)
