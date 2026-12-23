import { zonedDayStart } from '@/i18n/format'

export type Motiu = 'festa' | 'castanyada' | 'nadal' | 'carnestoltes' | 'santjordi' | 'santjoan'

/** El diumenge de Pasqua (algorisme de Meeus). */
function pasqua(any: number): number {
  const a = any % 19
  const b = Math.floor(any / 100)
  const c = any % 100
  const h =
    (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return Date.UTC(any, Math.floor(n / 31) - 1, (n % 31) + 1)
}

/** Què es penja del cordill segons el dia de la festa. */
export function motiuDe(starts: Date): Motiu {
  const dia = new Date(zonedDayStart(starts))
  const md = (dia.getUTCMonth() + 1) * 100 + dia.getUTCDate()
  if (md >= 1025 && md <= 1102) return 'castanyada'
  if (md >= 1208 || md <= 106) return 'nadal'
  if (md >= 420 && md <= 426) return 'santjordi'
  if (md >= 619 && md <= 625) return 'santjoan'
  // Del Dijous Gras al Dimecres de Cendra, 46 dies abans de Pasqua.
  const abans = (pasqua(dia.getUTCFullYear()) - dia.getTime()) / 86_400_000
  return abans >= 46 && abans <= 52 ? 'carnestoltes' : 'festa'
}
