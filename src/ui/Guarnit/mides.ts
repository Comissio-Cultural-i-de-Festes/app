import type { Motiu } from './dates'
import { AMPLE, AREA, puntsDe } from './xifres'

/**
 * Colors literals, com els adhesius: són coses impreses i no canvien amb el tema. Tota
 * peça porta la vora crema del retall, que és el que la separa del fons.
 */
export const V = '#db0815'
export const V2 = '#8f0810'
export const C = '#fff9ef'
export const C2 = '#dccfb9'
export const N = '#1b1412'
export const N2 = '#4a3d38'

export const rodona = (x: number, y: number, r: number) =>
  `M${String(x - r)} ${String(y)}a${String(r)} ${String(r)} 0 1 0 ${String(2 * r)} 0a${String(r)} ${String(r)} 0 1 0 ${String(-2 * r)} 0Z`

export const CUA = 'M-16 0H16V44L0 32L-16 44Z'
export const FANAL = 'M-9 5C-19 12-19 28-9 35H9C19 28 19 12 9 5Z'
export const CASTANYA = 'M0 1C5 9 18 13 17 26C16 36 7 39 0 39C-7 39-16 36-17 26C-18 13-5 9 0 1Z'

/** La forma de la peça de qui mira, i a quina alçada porta l'estel. */
export const MEVA: Record<Motiu, { readonly d: string; readonly y: number }> = {
  festa: { d: CUA, y: 17 },
  castanyada: { d: CASTANYA, y: 24 },
  nadal: { d: rodona(0, 22, 17), y: 22 },
  carnestoltes: { d: 'M-18 0H18V40H-18Z', y: 20 },
  santjordi: { d: 'M-18 0H18V40H-18Z', y: 20 },
  santjoan: { d: FANAL, y: 20 },
}

/** Del mig cap enfora: dues peces queden juntes, i no una a cada punta. */
export function delMig(quants: number): number[] {
  const mig = Math.floor(quants / 2)
  return Array.from({ length: quants }, (_, i) => i).sort(
    (a, b) => Math.abs(a - mig) - Math.abs(b - mig) || a - b,
  )
}

/** Sempre els mateixos números, perquè el dibuix no canviï d'una vegada a l'altra. */
export function atzar(llavor: number): () => number {
  let s = llavor
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Com més gent, més petites i més cordills. Quan no n'hi caben més, s'atura. */
const TALLES = [
  { k: 1, files: 3 },
  { k: 0.68, files: 6 },
  { k: 0.46, files: 9 },
] as const

export interface Tall {
  readonly k: number
  readonly per: number
  readonly files: number
}

export function tallDe(ample: number, alt: number, gent: number): Tall | null {
  let darrer: Tall | null = null
  for (const { k, files: maxim } of TALLES) {
    const files = Math.min(maxim, 1 + Math.floor((alt - 44 * k - 30) / (60 * k)))
    if (files < 1) continue
    darrer = { k, per: Math.max(4, Math.floor(ample / (47 * k))), files }
    if (darrer.per * files >= gent) return darrer
  }
  return darrer
}

/** Un cos de la casa: x, amplada, alçada fins al ràfec, columnes i files de finestres. */
type Cos = readonly [number, number, number, number, number]

/** Tres cossos, i el del mig és l'últim i el que porta el portal i la teulada alta. */
const CASES: readonly {
  readonly cap: number
  readonly fin: readonly [number, number]
  readonly cossos: readonly [Cos, Cos, Cos]
}[] = [
  {
    cap: 12,
    fin: [15, 20],
    cossos: [
      [34, 72, 66, 2, 1],
      [262, 92, 92, 2, 2],
      [98, 164, 122, 3, 2],
    ],
  },
  {
    cap: 26,
    fin: [13, 17],
    cossos: [
      [20, 84, 92, 3, 2],
      [278, 92, 104, 3, 3],
      [96, 186, 132, 4, 3],
    ],
  },
  {
    cap: 44,
    fin: [11, 14],
    cossos: [
      [10, 98, 106, 4, 3],
      [280, 100, 120, 4, 3],
      [100, 188, 148, 5, 4],
    ],
  },
  {
    cap: 66,
    fin: [9.5, 12],
    cossos: [
      [6, 104, 122, 5, 4],
      [278, 106, 130, 5, 4],
      [102, 184, 156, 6, 5],
    ],
  },
]

/** Per sota d'això les finestres ja no es distingeixen. */
export const MINIM = 0.6

export function casaDe(vol: number) {
  return CASES.find((c) => vol <= c.cap) ?? CASES[CASES.length - 1]
}

/** Quantes finestres dels altres s'encenen, de les que hi ha. */
export function enceses(gent: number, places: number | null, finestres: number): number {
  if (places === null || places <= finestres + 1) return Math.min(gent, finestres)
  return gent === 0 ? 0 : Math.max(1, Math.floor((finestres * gent) / (places - 1)))
}

/** Tres mides. A partir de l'última, el número és ple i ho diu el text de sota. */
const TRAMS = [24, 60, 150]

export function midaDe(gent: number): number {
  return TRAMS.find((t) => gent < t) ?? 150
}

/** Els punts de totes les xifres, repartits segons la tinta de cadascuna. */
export function puntsDelDia(dia: string, quants: number): (readonly [number, number])[] {
  const xifres = [...dia].map(Number)
  const inici = xifres.map((_, i) =>
    xifres.slice(0, i).reduce((suma, x) => suma + (AMPLE[x] ?? 0), 0),
  )
  const punts = xifres.map(puntsDe)
  const posats = xifres.map(() => 0)
  return Array.from({ length: quants }, () => {
    let on = 0
    xifres.forEach((x, i) => {
      const buit = (n: number, xifra: number | undefined) =>
        (posats[n] ?? 0) / (AREA[xifra ?? 0] ?? 1)
      if (buit(i, x) < buit(on, xifres[on])) on = i
    })
    const n = posats[on] ?? 0
    posats[on] = n + 1
    const [x, y] = punts[on]?.[n] ?? [0, 0]
    return [(inici[on] ?? 0) + x, y] as const
  })
}
