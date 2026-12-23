import artwork from './mascota.svg?inline'
import { env } from './env'

/**
 * La clau pública VAPID va al paquet; la privada és un secret de l'Edge Function.
 * Opcional: sense clau no hi ha avisos.
 */
export const mascot = env.appLogo === 'comi' ? { src: artwork, width: 233, height: 304 } : null
