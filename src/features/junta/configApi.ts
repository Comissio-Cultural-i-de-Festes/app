import type { Period } from '@/features/ranking/api'
import { DbError, unwrapAs } from '@/lib/db'
import type { Escola } from '@/lib/model'
import { supabase } from '@/lib/supabase'

import { toLocalInput, fromLocalInput } from './eventFormApi'

/**
 * Les tres taules que configura la junta.
 *
 * Totes tres es podien escriure directament des del client fins a les
 * migracions 24 a 26, amb una política d'admin `for all` i sense rastre. Tota la
 * resta ja havia passat a funcions auditades: les invitacions a la 16, la
 * publicació a la 19, l'esborrat d'un esdeveniment a la 22. Aquestes eren
 * l'última manera de canviar el que significa l'app sense deixar cap marca.
 *
 * També són les tres que, fins ara, només podia tocar algú amb un compte al
 * tauler de Supabase. Això és una sola persona.
 */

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

/**
 * Un límit de terme és un dia, no un moment.
 *
 * `toLocalInput` ja fa la part difícil: convertir un instant UTC en el text
 * d'hora de rellotge que un input pot contenir, a la zona de l'associació i no
 * a la del visitant. Té set proves al darrere. Això és el mateix amb l'hora
 * retallada, així que ningú no ha de dir a quin minut comença el segon terme.
 */
export function toDateInput(iso: string | null, timeZone: string): string {
  return toLocalInput(iso, timeZone).slice(0, 10)
}

/** I la tornada: mitjanit a la zona de l'associació aquell dia. */
export function fromDateInput(value: string, timeZone: string): string | null {
  return fromLocalInput(`${value}T00:00`, timeZone)
}

/**
 * La cadena de límits que la pantalla edita de fet.
 *
 * Quatre files amb un inici i un final cadascuna no és el que és un calendari.
 * El final d'un terme ÉS l'inici del següent, i editar-los com a camps separats
 * és com s'escriu un forat o una superposició en primer lloc, cosa que és
 * exactament el que `admin_save_periods` ara refusa.
 *
 * Així que la pantalla edita N+1 dates per a N termes, i això les torna a
 * convertir en files. La fila del curs complet segueix el primer límit en lloc
 * de tenir un camp propi: dos inputs que vulguin dir tots dos «quan comença el
 * curs» és un problema pitjor que el que resoldrien.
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
