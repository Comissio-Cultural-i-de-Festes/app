import { useQuery } from '@tanstack/react-query'

import { endOfEvent } from '@/lib/eventEnd'
import type { EventRow } from '@/lib/schema'

import { type Night, fetchNights, photoKeys } from './api'
import { shouldOfferExitPhoto, wasDismissed } from './exitCard'

/**
 * Fora del component perquè l'Inici ho sàpiga sense pintar la targeta. El «ara no» va
 * per consulta perquè `localStorage` no es pot subscriure.
 */

export interface ExitOffer {
  readonly event: EventRow
  readonly night: Night
}

export function useExitOffer(event: EventRow | null): ExitOffer | null {
  const nights = useQuery({
    queryKey: photoKeys.nights(),
    queryFn: fetchNights,
    enabled: event !== null,
  })

  const dismissed = useQuery({
    queryKey: photoKeys.exitDismissed(event?.id ?? ''),
    queryFn: () => wasDismissed(event?.id ?? ''),
    enabled: event !== null,
  })

  const night = nights.data?.find((n) => n.event_id === event?.id)

  // `dismissed` encara sense resposta vol dir que no ho sabem: millor no
  // oferir-la un frame i haver-la de retirar.
  if (event === null || night === undefined || dismissed.data !== false) return null
  if (!shouldOfferExitPhoto(endOf(event), night.exit_photo_url !== null, event.id)) return null

  return { event, night }
}

/** Quan la festa ja havia acabat, que no és quan va començar. */
function endOf(event: EventRow): Date {
  return new Date(endOfEvent(event.starts_at, event.ends_at))
}
