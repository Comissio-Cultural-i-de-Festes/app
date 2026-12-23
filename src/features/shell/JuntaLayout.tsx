import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, useLocation, useMatch } from 'react-router'

import { preloadDoor } from '@/features/door/preload'
import { JuntaNav } from '@/features/junta/JuntaNav'
import { PortesRecordadesBlock } from '@/features/junta/PortesRecordadesBlock'
import { PROFILE_CLOCK, isJunta, useMyProfile } from '@/features/session/useMyProfile'
import { useAvailability } from '@/lib/useAvailability'

import { GateUnreachable, GateWaiting } from './Gate'
import { JuntaScreenBoundary } from './JuntaScreenBoundary'
import { JuntaStrings } from './JuntaStrings'
import { prefetchJunta } from './startPrefetch'

/**
 * No és seguretat (ho és la RLS): només evita pantalles buides. Aquí s'allibera la columna de 430
 * px.
 */
export function JuntaLayout() {
  const { t } = useTranslation()
  const profile = useMyProfile()
  const view = useAvailability(profile, { clock: PROFILE_CLOCK })
  const scanner = useMatch('/junta/escaner/:eventId')
  const alta = useMatch('/junta/alta/:eventId')
  const { pathname } = useLocation()
  const lobby = useMatch({ path: '/junta', end: true })
  const client = useQueryClient()
  const juntaProfile = isJunta(profile.data)
  const atDoor = scanner !== null || alta !== null

  // Només al rebedor, per no competir amb la cua de l'escàner.
  const atLobby = lobby !== null
  useEffect(() => {
    if (juntaProfile && atLobby) void prefetchJunta(client)
  }, [client, juntaProfile, atLobby])

  // A `#root`, que és qui limita l'amplada.
  useEffect(() => {
    const root = document.getElementById('root')
    root?.setAttribute('data-wide', 'true')
    return () => {
      root?.removeAttribute('data-wide')
    }
  }, [])

  // La porta queda baixada abans de ser-hi (vegeu `preload.ts`).
  useEffect(() => {
    if (juntaProfile) void preloadDoor()
  }, [juntaProfile])

  // Decidir amb el perfil en vol faria fora els admins. L'escàner i l'alta no esperen: ja tenen
  // `DOOR_PATIENCE_MS`.
  if (view.loading && !atDoor) return <GateWaiting />

  // Un perfil que no ha carregat no diu «no és de la junta». L'escàner i l'alta han de funcionar
  // sense xarxa; la seguretat la posa el servidor, que refusa les lectures de qui no és de la
  // junta. Amb el perfil ja sabut, un refresc que falla no treu la pantalla.
  if (view.unavailable && !profile.data && !atDoor) {
    return (
      <GateUnreachable message={t(view.messageKey)} onRetry={view.retry}>
        <PortesRecordadesBlock className="mt-6 max-w-[430px]" />
      </GateUnreachable>
    )
  }

  // `null` és una resposta: el servidor diu que aquest compte no té perfil.
  const unknown = !profile.data && view.state !== 'ready'
  if (!juntaProfile && !unknown) return <Navigate to="/" replace />

  // L'ordre de l'arbre ha de ser estable o l'escàner s'apagaria en sortir la barra.
  return (
    <>
      {juntaProfile ? <JuntaNav /> : null}
      <JuntaScreenBoundary key={pathname}>
        <JuntaStrings>
          <Outlet />
        </JuntaStrings>
      </JuntaScreenBoundary>
    </>
  )
}
