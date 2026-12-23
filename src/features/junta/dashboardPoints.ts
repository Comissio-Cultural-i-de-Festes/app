import type { MotiveRow } from './dashboardApi'

/**
 * D'on surten els punts. Les sancions en queden fora encara que siguin positives (una base sense la
 * migració 82 les pot enviar). Els percentatges es calculen sobre les fonts, no sobre el net.
 */

/** Mai no són font de punts. `avis_retirat` només el pot enviar una base anterior a la 82. */
const SANCIONS: readonly string[] = ['avis', 'avis_retirat']

/** Una barra del gràfic: la fila, i la seva part del pastís ja repartida. */
export interface Bar extends MotiveRow {
  readonly pct: number
}

export interface PointsSplit {
  /** El que es dibuixa: motius que han donat punts, amb el seu percentatge. */
  readonly sources: readonly Bar[]
  /** El que va a la línia de text de sota, amb el seu signe. */
  readonly notSources: readonly MotiveRow[]
}

export function splitPoints(rows: readonly MotiveRow[]): PointsSplit {
  const isSource = (r: MotiveRow) => !SANCIONS.includes(r.motivo) && r.punts > 0
  const fonts = rows.filter(isSource)
  const pcts = sharePercents(fonts.map((r) => r.punts))
  return {
    sources: fonts.map((r, i) => ({ ...r, pct: pcts[i] ?? 0 })),
    notSources: rows.filter((r) => !isSource(r)),
  }
}

/**
 * Percentatges que sumen 100 exactament, pel mètode de la resta més gran. Amb total zero, tot
 * zeros.
 */
export function sharePercents(values: readonly number[]): number[] {
  const total = values.reduce((n, v) => n + v, 0)
  if (total <= 0) return values.map(() => 0)

  const rows = values.map((v, i) => {
    const exact = (v / total) * 100
    const sencer = Math.floor(exact)
    return { i, v, sencer, resta: exact - sencer }
  })

  // A igualtat de resta, la fila més gran.
  const sobren = 100 - rows.reduce((n, r) => n + r.sencer, 0)
  const guanyen = new Set(
    [...rows]
      .sort((a, b) => b.resta - a.resta || b.v - a.v || a.i - b.i)
      .slice(0, Math.max(0, sobren))
      .map((r) => r.i),
  )

  return rows.map((r) => r.sencer + (guanyen.has(r.i) ? 1 : 0))
}
