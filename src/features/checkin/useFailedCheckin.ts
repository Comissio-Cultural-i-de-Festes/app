import { useQuery } from '@tanstack/react-query'

import { useUserId } from '@/features/session/useUserId'

import { type FailedCheckin, failedCheckins } from './failed'
import { checkinQueueKeys } from './useCheckinPending'

/**
 * Amb react-query i no `useState`, perquè el buidatge de la cua acaba després de muntar
 * i l'avís ha de sortir llavors.
 */
export function useFailedCheckin(): FailedCheckin | undefined {
  const userId = useUserId()
  const failed = useQuery({
    queryKey: checkinQueueKeys.failed(),
    queryFn: () => failedCheckins(userId),
  })

  return failed.data?.[0]
}
