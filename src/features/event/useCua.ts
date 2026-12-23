import { useQuery } from '@tanstack/react-query'

import { useAvailability } from '@/lib/useAvailability'
import { useOnline } from '@/lib/useOnline'

import { eventKeys, fetchWaitlist } from './api'

/** El torn el diu `waitlist_my_turn`, mai el recompte. Els casos són a `Resposta.cua.test.tsx`. */
export interface Cua {
  /** `null` si no se sap ara mateix. */
  readonly esperant: number | null
  readonly posicio: number | null
  readonly meToca: boolean
  /** Encara pot arribar. */
  readonly carregant: boolean
}

export function useCua(eventId: string, enabled = true): Cua {
  const query = useQuery({
    queryKey: eventKeys.waitlist(eventId),
    queryFn: () => fetchWaitlist(eventId),
    enabled,
    // La plaça s'allibera des d'un altre mòbil.
    staleTime: 0,
  })
  const view = useAvailability(query)
  const online = useOnline()
  // Una còpia d'abans de perdre la xarxa val per al lloc a la cua, no per al torn.
  const fresca = online && !query.isError ? query.data : undefined
  return {
    esperant: fresca?.total ?? null,
    posicio: query.data?.posicio ?? null,
    meToca: fresca?.meToca ?? false,
    carregant: enabled && view.loading,
  }
}
