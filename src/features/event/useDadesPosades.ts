import { useQuery } from '@tanstack/react-query'

import { useUserId } from '@/features/session/useUserId'

import { fetchDemanaViatger, fetchMevaMarca, viatgerKeys } from './viatgerApi'

/**
 * Si ja he posat les dades de viatger d'aquest pla. `null` mentre no se sap.
 *
 * Amb les mateixes claus que `ViatgerBlock`: a la fitxa no surt cap petició de més.
 */
export function useDadesPosades(eventId: string, enabled: boolean): boolean | null {
  const userId = useUserId()
  const demana = useQuery({
    queryKey: viatgerKeys.demana(eventId),
    queryFn: () => fetchDemanaViatger(eventId),
    enabled,
  })
  const marca = useQuery({
    queryKey: viatgerKeys.marca(eventId, userId),
    queryFn: () => fetchMevaMarca(eventId, userId),
    enabled: enabled && demana.data === true,
  })
  if (demana.data === false) return false
  return marca.data === undefined ? null : marca.data !== null
}
