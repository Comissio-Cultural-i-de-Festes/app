import { useQuery } from '@tanstack/react-query'
import { type Access, accessOf } from './access'

import { type MyProfile, fetchProfile, profileKeys } from './profile'
import { useUserId } from './useUserId'

/** `role` i `estat` surten de la fila i no del JWT, que pot ser vell. */
export function useMyProfile() {
  const userId = useUserId()

  return useQuery({
    queryKey: profileKeys.of(userId),
    queryFn: () => fetchProfile(userId),
  })
}

/** El rellotge que comparteixen les portes que esperen el perfil: vegeu `useAvailability`. */
export const PROFILE_CLOCK = 'profile'

export function isJunta(profile: MyProfile | null | undefined): boolean {
  return profile?.role === 'admin' || profile?.role === 'owner'
}

/**
 * L'escola és l'única obligatòria; `extern` també compta com a resposta (migració 96).
 */
export function needsOnboarding(profile: MyProfile | null | undefined): boolean {
  return profile?.escola === null && !profile.extern
}

/** `accessOf` sobre el perfil propi: el que els blocs consulten abans de pintar un recompte. */
export function useAccess(): Access {
  const { data: profile } = useMyProfile()
  return accessOf(profile)
}
