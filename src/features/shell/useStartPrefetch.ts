import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'

import type { MyProfile } from '@/features/session/profile'
import { useUserId } from '@/features/session/useUserId'

import { readStartHint, startPlan, writeStartHint } from './startHint'
import { prefetchHome, prefetchJunta } from './startPrefetch'

/**
 * Posa en marxa l'arrencada en paral·lel i recorda per a la propera.
 *
 * Penja de la porta del primer cop perquè és el primer que es munta amb sessió:
 * és l'únic lloc des d'on les consultes surten a la vegada que el perfil. Només
 * mira la ruta en muntar-se; la porta no es desmunta en navegar, i el que es
 * demana després ho fa cada pantalla.
 *
 * Torna si aquest mòbil ja sap que aquest compte és actiu i ha fet el primer cop. A
 * un pendent o una baixa la RLS li torna buit, i abans del perfil un recompte buit
 * es pintaria com si fos el de debò.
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
