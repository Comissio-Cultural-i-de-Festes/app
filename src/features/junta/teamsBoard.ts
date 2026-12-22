import type { PersonRow } from '@/features/gimcana/api'
import { fold } from '@/lib/nom'

/**
 * Triar equip i tocar noms; tocar qui ja hi és el treu. Ordre alfabètic fix perquè la
 * fila no salti.
 */

/** Cap a on va algú quan la junta toca la seva fila. `null` és «sense equip». */
export function tapTarget(person: PersonRow, active: string): string | null {
  return person.equip_id === active ? null : active
}

/** La llista amb una persona canviada d'equip, sense tocar les altres. */
export function withTeam(
  people: readonly PersonRow[],
  userId: string,
  equipId: string | null,
): PersonRow[] {
  return people.map((p) => (p.user_id === userId ? { ...p, equip_id: equipId } : p))
}

/** Quanta gent hi ha a cada equip, i quanta sense equip (clau `null`). */
export function countByTeam(people: readonly PersonRow[]): Map<string | null, number> {
  const counts = new Map<string | null, number>()
  for (const p of people) counts.set(p.equip_id, (counts.get(p.equip_id) ?? 0) + 1)
  return counts
}

export function visiblePeople(
  people: readonly PersonRow[],
  query: string,
  onlyWithoutTeam: boolean,
): PersonRow[] {
  const q = fold(query.trim())
  return people.filter(
    (p) => (!onlyWithoutTeam || p.equip_id === null) && (q === '' || fold(p.nombre).includes(q)),
  )
}
