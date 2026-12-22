import artwork from './mascota.svg?inline'
import { env } from './env'

/**
 * El caràcter de l'associació, per als pocs moments que se'l guanya.
 *
 * No té cap nom aquí a propòsit: l'associació n'està triant un, i cap part
 * de l'app necessita dir-lo.
 *
 * A part de `brand.ts`, perquè ningú no la descarregui per dibuixar una
 * capçalera: només viatja amb el paper que diu que ets dins. El manual en fixa
 * les condicions (mai per sota de 96 px d'amplada, vermella sobre fons clar,
 * mai invertida) i no apareix mai al costat d'un QR, un pagament, un error o
 * una pantalla buida, on un guiny seria una broma a costa d'algú.
 */
export const mascot = env.appLogo === 'comi' ? { src: artwork, width: 233, height: 304 } : null
