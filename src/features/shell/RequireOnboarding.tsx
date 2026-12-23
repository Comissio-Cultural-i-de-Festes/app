import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'

import { isReturnPath, rememberReturn } from '@/features/entry/returnTo'
import { PROFILE_CLOCK, needsOnboarding, useMyProfile } from '@/features/session/useMyProfile'
import { useAvailability } from '@/lib/useAvailability'

import { GateWaiting } from './Gate'
import { useStartPrefetch } from './useStartPrefetch'

/**
 * Ruta contenidora, així cobreix també els enllaços directes. Espera el perfil només
 * mentre pot arribar; sense xarxa deixa passar.
 */
export function RequireOnboarding() {
  const profile = useMyProfile()
  // Qui ja ha entrat en aquest mòbil no espera el perfil per veure la seva paret:
  // era una pantalla en blanc a cada obertura, mentre les dades ja venien. Si el
  // perfil arriba i diu que falta l'escola, se'n va al primer cop igualment.
  const known = useStartPrefetch(profile.data)
  const { loading } = useAvailability(profile, { clock: PROFILE_CLOCK })
  const [through, setThrough] = useState(known)
  const { pathname } = useLocation()
  const toOnboarding = !profile.isError && needsOnboarding(profile.data)

  // Qui entra amb el codi del correu ha perdut la ruta desada: es torna a deixar si és
  // de les que es recorden.
  useEffect(() => {
    if (toOnboarding && isReturnPath(pathname)) rememberReturn(pathname)
  }, [toOnboarding, pathname])

  // Un cop oberta no es torna a tancar, o un perfil que falla entraria en bucle.
  if (!loading && !through) setThrough(true)

  if (loading && !through) return <GateWaiting />

  // Un perfil que no ha carregat no és un perfil sense escola. Deixar passar
  // l'app vol dir una pantalla d'inici buida amb un reintent, cosa honesta.
  // Redirigir portaria algú a un formulari que ja ha omplert.
  if (!profile.isError && needsOnboarding(profile.data))
    return <Navigate to="/primer-cop" replace />

  return <Outlet />
}
