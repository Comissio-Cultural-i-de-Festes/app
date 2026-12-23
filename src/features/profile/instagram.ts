/**
 * Normalització, validació i enllaç d'Instagram. `isInstagramHandle` repeteix el CHECK de la
 * migració 70, que és la barrera de debò.
 * El patró no ha de dur la bandera `m`, o passaria `algu\nhttps://…`.
 */

/** El màxim que accepta Instagram, i el que diu el `CHECK` de la migració 70. */
export const INSTAGRAM_MAX = 30

const HANDLE = /^[A-Za-z0-9._]{1,30}$/

/** Només `trim` i treu l'`@`. Buit és null, perquè la columna refusa la cadena buida. */
export function normaliseInstagram(raw: string): string | null {
  const trimmed = raw.trim().replace(/^@/, '')
  return trimmed === '' ? null : trimmed
}

/** El mateix que el `CHECK` de la columna, ni més estret ni més ample. */
export function isInstagramHandle(value: string): boolean {
  return HANDLE.test(value)
}

/** Amb `https`: l'esquema `instagram://` no fa res si l'app no hi és. */
export function instagramUrl(handle: string): string {
  return `https://instagram.com/${handle}`
}
