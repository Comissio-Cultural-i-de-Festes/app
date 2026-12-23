import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'

import type { MyProfile } from '@/features/session/profile'
import { useUserId } from '@/features/session/useUserId'

import { readStartHint, startPlan, writeStartHint } from './startHint'
import { prefetchHome, prefetchJunta } from './startPrefetch'

/**
 * Des d'aquí les consultes surten alhora que el perfil. Torna cert si el mòbil ja sap
 * que el compte és actiu.
 */
export function useStartPrefetch(profile: MyProfile | null | undefined): boolean {
  const client = useQueryClient()
  const userId = useUserId()
  const { pathname } = useLocation()
  const [first] = useState(pathname)
  const [hint] = useState(() => readStartHint(userId))

  useEffect(() => {
    const plan = startPlan(first, hint)
    if (plan === 'home') void prefetchHome(client, userId)
    if (plan === 'junta') void prefetchJunta(client)
  }, [client, userId, first, hint])

  useEffect(() => {
    if (profile) writeStartHint(userId, profile)
  }, [userId, profile])

  return hint?.escola === true && hint.estat === 'actiu'
}
