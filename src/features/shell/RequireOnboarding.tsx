import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'

import { isReturnPath, rememberReturn } from '@/features/entry/returnTo'
import { PROFILE_CLOCK, needsOnboarding, useMyProfile } from '@/features/session/useMyProfile'
import { useAvailability } from '@/lib/useAvailability'

import { GateWaiting } from './Gate'
import { useStartPrefetch } from './useStartPrefetch'

/**
 * Ningú no passa la porta sense una escola.
 *
 * Una ruta contenidora en lloc d'una redirecció dins de cada pantalla: hi ha un
 * sol lloc on fer-ho bé, i una pantalla a la qual s'arriba per un enllaç
 * compartit queda coberta igual que la pantalla d'inici.
 *
 * L'espera importa. Redirigir mentre el perfil encara és en vol enviaria tothom
 * a les preguntes de la primera vegada durant un moment a cada arrencada en
 * fred, cosa que és incorrecta i desagradable de veure.
 *
 * Però només mentre encara pot acabar. Fora de línia la consulta del perfil es
 * posa en pausa en lloc de fallar, així que `isPending` es queda a true mentre
 * no hi ha senyal, i en una xarxa que accepta peticions i mai no contesta es
 * queda a true per sempre: les dues coses van deixar la gent en «Un segon…»
 * sense res a prémer. Superat qualsevol dels dos casos, això deixa passar,
 * exactament com ja feia per a una fallada: el QR desat al mòbil és darrere
 * d'aquesta porta, i les pantalles de dins ja diuen elles mateixes que no hi
 * ha connexió. Quan el perfil arriba i falta l'escola, la redirecció de més
 * avall igualment passa.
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

  // Qui entra amb el codi del correu a la mateixa pestanya d'una fitxa ja hi
  // és, i `App` ha esborrat la ruta desada en veure-ho. Se'n va a `/primer-cop`
  // i en acabar torna a `/`: si aquí no es torna a deixar, la fitxa es perd.
  // Només si la ruta és de les que es recorden: `rememberReturn('/')` buidaria
  // la que va deixar el camí de Google.
  useEffect(() => {
    if (toOnboarding && isReturnPath(pathname)) rememberReturn(pathname)
  }, [toOnboarding, pathname])

  // Un cop oberta, no es torna a tancar. Una consulta fallada torna a «pending»
  // quan qualsevol pantalla de dins la torna a demanar en muntar-se, i tornar a
  // l'espera aquí desmuntava aquella pantalla, que deixava de demanar-la, que
  // la feia fallar, que obria la porta, que tornava a muntar la pantalla: amb
  // el perfil donant 500, «Un segon…» per sempre i una petició cada segon.
  if (!loading && !through) setThrough(true)

  if (loading && !through) return <GateWaiting />

  // Un perfil que no ha carregat no és un perfil sense escola. Deixar passar
  // l'app vol dir una pantalla d'inici buida amb un reintent, cosa honesta.
  // Redirigir portaria algú a un formulari que ja ha omplert.
  if (!profile.isError && needsOnboarding(profile.data))
    return <Navigate to="/primer-cop" replace />

  return <Outlet />
}
