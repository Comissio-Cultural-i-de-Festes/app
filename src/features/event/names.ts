import { useQuery } from '@tanstack/react-query'

import type { Face } from '@/features/home/summary'
import { DbError } from '@/lib/db'
import { supabase } from '@/lib/supabase'

/**
 * Els noms de les primeres cares.
 *
 * El resum d'un esdeveniment porta les cares i no els noms, i «Hi van 9» no fa venir
 * ningú: el que fa venir és que hi vagi la Marta. Es demanen a part, i mentre no
 * arriben es diu el número, que ja és cert.
 */
const QUANTS = 2

export function useFaceNames(faces: readonly Face[]) {
  const ids = faces.slice(0, QUANTS).map((face) => face.user_id)
  return useQuery({
    queryKey: ['face-names', ...ids],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('id, nombre').in('id', ids)
      if (error) throw new DbError(error)
      return new Map(data.map((row) => [row.id, row.nombre]))
    },
    enabled: ids.length > 0,
    staleTime: 10 * 60_000,
  })
}

/** Tots els de les primeres cares o cap: un de sol sembla que els altres s'amaguin. */
export function facesNames(
  faces: readonly Face[],
  names: ReadonlyMap<string, string> | undefined,
): readonly string[] {
  const shown = faces.slice(0, QUANTS).map((face) => names?.get(face.user_id))
  return shown.every((name): name is string => name !== undefined) ? shown : []
}
