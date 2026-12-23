import type { Escola } from '@/lib/model'
import type { PeriodRow, RankingReturn, SchoolReturn } from '@/lib/schema'
import { unwrapAs } from '@/lib/db'
import { supabase } from '@/lib/supabase'

/**
 * Sense passar a camelCase: un canvi de columna passaria els tipus i donaria
 * `undefined`.
 */

export type Period = PeriodRow

/** `avatar_url` i `escola` són realment nul·lables; RETURNS TABLE no ho pot dir. */
export type RankingRow = Omit<RankingReturn, 'avatar_url' | 'escola'> & {
  readonly avatar_url: string | null
  readonly escola: Escola | null
}

export type SchoolRow = Omit<SchoolReturn, 'escola'> & { readonly escola: Escola }

export interface Bounds {
  readonly from: string | null
  readonly to: string | null
}

const HOUR_MS = 3_600_000
const WEEK_MS = 7 * 24 * HOUR_MS

/** Arrodonit a l'hora perquè la clau de consulta sigui estable. */
export function hourFloorIso(now: number = Date.now()): string {
  return new Date(Math.floor(now / HOUR_MS) * HOUR_MS).toISOString()
}

export function weekAgoIso(now: number = Date.now()): string {
  return hourFloorIso(now - WEEK_MS)
}

export function periodBounds(period: Period | null): Bounds {
  return { from: period?.starts_at ?? null, to: period?.ends_at ?? null }
}

/**
 * El mateix criteri que `private.periode_curs()`: la primera fila `global` per `ordre`
 * i `codi`, o null. No és `defaultPeriod`, que la junta pot reordenar.
 */
export function cursPeriod(periods: readonly Period[] | undefined): Period | null {
  const globals = (periods ?? []).filter((p) => p.mena === 'global')
  if (globals.length === 0) return null
  return globals.reduce((millor, p) =>
    p.ordre < millor.ordre || (p.ordre === millor.ordre && p.codi < millor.codi) ? p : millor,
  )
}

/**
 * Si «aquesta setmana» té sentit per al període seleccionat.
 *
 * Mostrar a algú quant s'ha mogut la setmana passada dins d'un trimestre que
 * va acabar al desembre no és una veritat més petita, és una de falsa. Quan el
 * període ja s'ha acabat, la columna de moviment desapareix.
 */
export function periodIsCurrent(period: Period | null, now: number = Date.now()): boolean {
  if (!period) return true
  const started = period.starts_at === null || Date.parse(period.starts_at) <= now
  const notEnded = period.ends_at === null || Date.parse(period.ends_at) > now
  return started && notEnded
}

export const rankingKeys = {
  periods: () => ['ranking', 'periods'] as const,
  individual: (b: Bounds) => ['ranking', 'individual', b.from, b.to] as const,
  schools: (b: Bounds) => ['ranking', 'schools', b.from, b.to] as const,
}

export async function fetchPeriods(): Promise<Period[]> {
  return unwrapAs<Period[]>(
    supabase
      .from('ranking_periods')
      .select('codi, etiqueta, mena, starts_at, ends_at, ordre')
      .order('ordre'),
  )
}

/**
 * Un límit obert és un argument omès, no un null.
 *
 * La funció declara `default null` per als dos, així que deixar-los fora és el
 * que demana «sense límit». Enviar un null explícit també funcionaria, però el
 * tipus Args generat els anomena cadenes opcionals, i això manté la crida
 * honesta en lloc de fer-hi cast.
 */
function args(bounds: Bounds): { p_from?: string; p_to?: string } {
  const out: { p_from?: string; p_to?: string } = {}
  if (bounds.from !== null) out.p_from = bounds.from
  if (bounds.to !== null) out.p_to = bounds.to
  return out
}

export async function fetchRanking(bounds: Bounds): Promise<RankingRow[]> {
  return unwrapAs<RankingRow[]>(supabase.rpc('ranking_period', args(bounds)))
}

export async function fetchSchools(bounds: Bounds): Promise<SchoolRow[]> {
  return unwrapAs<SchoolRow[]>(supabase.rpc('ranking_escoles_period', args(bounds)))
}

/**
 * Es demana el mateix rànquing amb el rellotge set dies enrere; no hi ha instantànies.
 */
export function positionDeltas(
  now: readonly RankingRow[],
  before: readonly RankingRow[],
): ReadonlyMap<string, number> {
  const was = new Map(before.map((r) => [r.user_id, r.posicio]))
  const deltas = new Map<string, number>()
  for (const row of now) {
    const previous = was.get(row.user_id)
    if (previous !== undefined) deltas.set(row.user_id, previous - row.posicio)
  }
  return deltas
}
