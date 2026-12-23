import { useQuery } from '@tanstack/react-query'

import { HERE, count } from '@/lib/queue'
import { useOnline } from '@/lib/useOnline'

/**
 * Només compta: qui envia la cua és `useCheckinQueue`, des de l'arrel. Amb react-query perquè el
 * recompte s'actualitzi quan s'envia.
 */

export const checkinQueueKeys = {
  pending: () => ['checkin', 'pending'] as const,
  /** Els refusats. Mateix motiu que `pending`: qui els mou no és qui els mira. */
  failed: () => ['checkin', 'failed'] as const,
}

export interface CheckinPending {
  readonly queued: number
  readonly online: boolean
}

export function useCheckinPending(): CheckinPending {
  const online = useOnline()

  const queued = useQuery({
    queryKey: checkinQueueKeys.pending(),
    queryFn: () => count(HERE),
  })

  return { queued: queued.data ?? 0, online }
}
