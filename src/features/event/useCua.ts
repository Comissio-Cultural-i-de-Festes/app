import { useQuery } from '@tanstack/react-query'

import { useAvailability } from '@/lib/useAvailability'
import { useOnline } from '@/lib/useOnline'

import { eventKeys, fetchWaitlist } from './api'

/**
 * Qui té dret a la plaça ho diu `waitlist_my_turn`, i aquí no es dedueix mai del
 * recompte. Els casos, que són els de `Resposta.cua.test.tsx`:
 *
 * | Qui mira                | La tira gran                                        |
 * | ----------------------- | --------------------------------------------------- |
 * | A la cua i em toca      | «Agafa la plaça», i es pot tocar                    |
 * | A la cua i no em toca   | Arrencada, amb el lloc, encara que quedin places    |
 * | Nou i hi ha cua         | «Fes cua», si els que esperen ja omplen el que queda |
 * | Nou i no n'hi ha        | «Hi vaig»                                           |
 * | Me l'han presa          | A la cua i cap resguard, amb el que torna la crida  |
 * | Sense xarxa             | A la cua, com si no em toqués; nou, «Si queda plaça» |
 */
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
