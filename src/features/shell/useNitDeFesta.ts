import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useLocation } from 'react-router'

import { fetchUpcoming, homeKeys, horizonIso } from '@/features/home/api'
import { useNow } from '@/lib/useNow'
import { useNit } from '@/ui/nit'

import { esNitDeFesta } from './nitDeFesta'

/**
 * A la fitxa demana la llista de la paret, perquè qui hi arriba per un enllaç no la té.
 * A l'escàner no.
 */

export function useNitDeFesta(): void {
  const now = useNow()
  const { pathname } = useLocation()
  const horizon = horizonIso(now)
  const events = useQuery({
    queryKey: homeKeys.upcoming(horizon),
    queryFn: () => fetchUpcoming(horizon),
    enabled: pathname.startsWith('/esdeveniment/'),
    // La clau porta l'hora: sense la llista d'abans, a cada hora en punt es faria de dia.
    placeholderData: keepPreviousData,
  })

  useNit(esNitDeFesta(events.data ?? [], now))
}
