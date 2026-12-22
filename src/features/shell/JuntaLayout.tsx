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
 * L'àrea de la junta.
 *
 * Sense barra de pestanyes: aquestes pantalles són un lloc on s'entra i del
 * qual es torna, i cadascuna dibuixa la seva manera de sortir («‹ Junta»,
 * «Deixa-ho», una creu).
 *
 * La guarda aquí no és el límit de seguretat. Ho és la seguretat a nivell de
 * fila, i es manté faci el que faci aquest component: un soci que escrigui
 * /junta a la barra rep llistes buides i errors 42501 de cada escriptura. Això
 * existeix perquè el que rep en lloc d'això sigui la pantalla d'inici, ja que
 * una pantalla plena de panells buits i fallades silencioses es llegeix com
 * «l'app està trencada» en lloc de «això no és per a tu».
 *
 * També és on s'allibera la columna de 430 píxels. Tot el que veu un soci la
 * manté a cada amplada; les tres pantalles de taula de la junta no, perquè
 * passar quaranta pagaments en una columna d'amplada de mòbil en un portàtil
 * és el tipus de cosa que fa que la gent es quedi amb el full de càlcul.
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

  // Només al rebedor. Les altres pantalles de la zona no el necessiten, i
  // l'escàner té la cua `SCANS` competint per la mateixa barra de cobertura.
  // Quan s'hi entra des d'una altra pantalla el perfil ja hi és, però les
  // dades de l'entrada encara no. En arrencada en fred ja les ha demanat la
  // porta de fora, i això no fa res (la cau les té o ja hi són en vol).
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

  // A profile that failed to load is not a profile that says "not junta".
  // Redirecting on it bounces an admin out of the door they are standing at,
  // on one bar of signal, with nothing on screen to explain why. The same goes
  // for one that never arrived: offline the query pauses instead of failing,
  // and this used to wait on it for ever.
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

  // Cada pantalla, dins de la seva xarxa: una d'escriptori que no és al mòbil,
  // sense cobertura, ho diu aquí i no recarrega. El perquè, al fitxer.
  //
  // La barra surt quan arriba el perfil i sempre davant de la pantalla: si la
  // pantalla canviés de lloc a l'arbre, l'escàner s'apagaria i es tornaria a engegar.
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
