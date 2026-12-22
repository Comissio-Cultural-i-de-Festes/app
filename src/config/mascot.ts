import artwork from './mascota.svg?inline'
import { env } from './env'

/**
 * The association's character, for the few moments that earn it.
 *
 * It has no name here on purpose: the association is choosing one, and nothing
 * in the app needs to say it.
 *
 * Apart from `brand.ts` so that nobody downloads it to draw a header: it only
 * travels with the slip that says you are in. The manual sets the terms — never
 * below 96 px across, red on a light ground, never inverted — and it never
 * appears next to a QR, a payment, an error or an empty screen, where a wink
 * would be a joke at somebody's expense.
 */
export const mascot = env.appLogo === 'comi' ? { src: artwork, width: 233, height: 304 } : null
