import { useQuery } from '@tanstack/react-query'

import { useUserId } from '@/features/session/useUserId'
import { useAvailability } from '@/lib/useAvailability'

import { fetchStreak, profileScreenKeys } from './api'

/**
 * Ratxa i millor marca per a `ComebackLine`. Es demana des de dalt, en paral·lel amb el rànquing,
 * per evitar un salt. `loading` s'acaba també si la consulta falla.
 */
export function useComeback(enabled = true): {
  readonly loading: boolean
  readonly best: number | null
} {
  const userId = useUserId()
  const streak = useQuery({
    queryKey: profileScreenKeys.streak(userId),
    queryFn: fetchStreak,
    enabled,
  })
  const view = useAvailability(streak)

  const best = streak.data?.millor ?? 0
  return {
    loading: enabled && view.loading,
    best: streak.data?.actual === 0 && best > 0 ? best : null,
  }
}
