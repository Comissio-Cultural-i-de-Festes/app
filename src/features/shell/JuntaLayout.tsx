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
 * La guarda no és seguretat (ho és la RLS): només evita ensenyar pantalles buides. Aquí
 * s'allibera la columna de 430 px.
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

  // A #root i no en un component, perquè el límit d'amplada viu a #root, i un
  // fill no pot eixamplar el seu propi pare.
  useEffect(() => {
    const root = document.getElementById('root')
    root?.setAttribute('data-wide', 'true')
    return () => {
      root?.removeAttribute('data-wide')
    }
  }, [])

  // Aquí i no al rebedor: s'hi pot entrar per qualsevol pantalla de la zona, i
  // el que importa és que la porta quedi baixada abans de ser-hi. El perquè és
  // a `preload.ts`.
  useEffect(() => {
    if (juntaProfile) void preloadDoor()
  }, [juntaProfile])

  // Decidir mentre el perfil encara és en vol faria fora cada admin per la porta
  // per on acaba d'entrar. L'escàner i l'alta no esperen: la porta ja té el seu
  // termini (`DOOR_PATIENCE_MS`), i sumar-hi el d'aquí eren catorze segons de cua.
  if (view.loading && !atDoor) return <GateWaiting />

  // Un perfil que no s'ha pogut carregar no diu «no és de la junta». Redirigir
  // fa fora una administradora de la porta amb una ratlla de cobertura, sense cap
  // explicació. Igual si no arriba mai: sense xarxa la consulta es posa en pausa
  // i no falla.
  //
  // L'escàner és l'excepció. Funciona sense xarxa —cada lectura va a la cua
  // `SCANS` abans de sortir i el servidor la valida quan arriba—, i la porta
  // de la casa rural és exactament on la junta l'obrirà sense cobertura i
  // amb el perfil sense carregar. Aquí no es decideix res de seguretat: qui no
  // és de la junta i hi arriba veu una càmera, i cada lectura que envia la
  // refusa el servidor.
  //
  // L'alta pel nom, pel mateix motiu: és l'altra eina de la porta, i quan torna
  // la xarxa carrega la llista sola. Sense, ella mateixa diu que no hi ha xarxa.
  //
  // I la pantalla que diu que no hi ha xarxa ofereix l'escàner de les portes
  // desades l'últim cop: en fred, sense el perfil ni la porta, és l'únic camí
  // que no passa per escriure'n l'adreça.
  //
  // Amb el perfil ja sabut, un refresc que falla no treu la pantalla que hi ha: s'hi
  // pot estar escrivint.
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
