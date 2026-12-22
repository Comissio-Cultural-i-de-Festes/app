import type { Period } from '@/features/ranking/api'
import { DbError, unwrapAs } from '@/lib/db'
import type { Escola } from '@/lib/model'
import { supabase } from '@/lib/supabase'

import { toLocalInput, fromLocalInput } from './eventFormApi'

/** S'escriuen amb funcions auditades (migracions 24 a 26). */

export const configKeys = {
  graus: () => ['junta', 'config', 'graus'] as const,
}

export interface Grau {
  readonly id: string
  readonly escola: Escola
  readonly nom: string
  readonly ordre: number
}

export async function fetchAllGraus(): Promise<Grau[]> {
  return unwrapAs<Grau[]>(
    supabase.from('graus').select('id, escola, nom, ordre').order('escola').order('ordre'),
  )
}

export async function saveGrau(grau: {
  readonly id: string | null
  readonly escola: Escola
  readonly nom: string
  readonly ordre: number
}): Promise<void> {
  const { error } = await supabase.rpc('admin_save_grau', {
    p_escola: grau.escola,
    p_nom: grau.nom,
    p_ordre: grau.ordre,
    ...(grau.id === null ? {} : { p_id: grau.id }),
  })
  if (error) throw new DbError(error)
}

export async function deleteGrau(id: string): Promise<void> {
  const { error } = await supabase.rpc('admin_delete_grau', { p_id: id })
  if (error) throw new DbError(error)
}

export async function setPointValue(value: {
  readonly mena: string
  readonly clau: string
  readonly punts: number
}): Promise<void> {
  const { error } = await supabase.rpc('admin_set_point_value', {
    p_mena: value.mena,
    p_clau: value.clau,
    p_punts: value.punts,
  })
  if (error) throw new DbError(error)
}

export async function savePeriods(periods: readonly Period[]): Promise<void> {
  const { error } = await supabase.rpc('admin_save_periods', {
    p_periods: periods as unknown as never,
  })
  if (error) throw new DbError(error)
}

/** Un límit de període és un dia: `toLocalInput` sense l'hora. */
export function toDateInput(iso: string | null, timeZone: string): string {
  return toLocalInput(iso, timeZone).slice(0, 10)
}

/** I la tornada: mitjanit a la zona de l'associació aquell dia. */
export function fromDateInput(value: string, timeZone: string): string | null {
  return fromLocalInput(`${value}T00:00`, timeZone)
}

/**
 * La pantalla edita N+1 dates per a N períodes, perquè no hi hagi forats ni
 * solapaments. El curs comença amb el primer.
 */
export function periodsFromChain(
  periods: readonly Period[],
  chain: readonly string[],
  timeZone: string,
): Period[] | null {
  const trams = periods.filter((p) => p.mena === 'tram').sort(byOrdre)
  if (chain.length !== trams.length + 1) return null

  const bounds = chain.map((day) => fromDateInput(day, timeZone))
  if (bounds.some((b) => b === null)) return null

  const first = bounds[0] ?? null

  return periods.map((period) => {
    if (period.mena !== 'tram') {
      // El curs comença on comença el primer terme i no acaba on acaba aquest. La
      // migració 24 exempta un `global` de la comprovació de cadena per això.
      return { ...period, starts_at: first, ends_at: null }
    }
    const index = trams.findIndex((t) => t.codi === period.codi)
    return { ...period, starts_at: bounds[index] ?? null, ends_at: bounds[index + 1] ?? null }
  })
}

/** Les dates on comencen els inputs: l'inici de cada terme, i després el
    final de l'últim. */
export function chainFromPeriods(periods: readonly Period[], timeZone: string): string[] {
  const trams = periods.filter((p) => p.mena === 'tram').sort(byOrdre)
  const last = trams[trams.length - 1]
  return [
    ...trams.map((t) => toDateInput(t.starts_at, timeZone)),
    toDateInput(last?.ends_at ?? null, timeZone),
  ]
}

function byOrdre(a: Period, b: Period): number {
  return a.ordre - b.ordre
}
