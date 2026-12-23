import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { useMyProfile } from '@/features/session/useMyProfile'
import { useUserId } from '@/features/session/useUserId'

import { qrQuery, readCachedToken } from './api'

/**
 * Desa el QR en entrar, per si el primer cop que cal és sense cobertura. Només a socis actius i si
 * encara no n'hi ha; si falla, ho torna a provar quan es refresqui el perfil.
 */
export function useQrPrefetch(): void {
  const userId = useUserId()
  const client = useQueryClient()
  const { data: profile, dataUpdatedAt } = useMyProfile()
  const active = profile?.estat === 'actiu'

  useEffect(() => {
    if (!active || readCachedToken(userId) !== null) return
    void client.prefetchQuery(qrQuery(userId))
  }, [client, userId, active, dataUpdatedAt])
}
