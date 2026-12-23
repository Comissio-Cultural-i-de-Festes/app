/**
 * Hores i minuts per separat; la base guarda minuts. Un camp buit és zero. Seixanta minuts o més és
 * invàlid.
 */

export interface CampsHores {
  readonly hores: string
  readonly minuts: string
}

/** El màxim de la columna a la base: tres dies, que és prou per a una casa rural. */
const MAX_MINUTS = 4320

export function campsDesDeMinuts(minuts: number): CampsHores {
  const total = Math.max(0, Math.round(minuts))
  return { hores: String(Math.floor(total / 60)), minuts: String(total % 60) }
}

/** Els minuts que representen els dos camps, o null si no en representen cap. */
export function minutsDesDeCamps(camps: CampsHores): number | null {
  const hores = tros(camps.hores)
  const minuts = tros(camps.minuts)
  if (hores === null || minuts === null) return null
  if (minuts > 59) return null

  const total = hores * 60 + minuts
  return total > MAX_MINUTS ? null : total
}

function tros(text: string): number | null {
  const net = text.trim()
  if (net === '') return 0
  const n = Number(net)
  return Number.isInteger(n) && n >= 0 ? n : null
}
