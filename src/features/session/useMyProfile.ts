import { useQuery } from '@tanstack/react-query'
import { type Access, accessOf } from './access'

import { type MyProfile, fetchProfile, profileKeys } from './profile'
import { useUserId } from './useUserId'

/**
 * Qui mira la pantalla.
 *
 * Tot el que depèn de la porta necessita una part d'això (si mostrar l'entrada
 * de la junta, si funciona el botó d'inscripció, si encara es deu l'onboarding),
 * així que és una sola consulta amb una sola clau. Tots els que la demanen la
 * comparteixen a través de la memòria cau en lloc de demanar-la a cada pantalla.
 *
 * `role` i `estat` surten de la pròpia fila i no del JWT, a propòsit. Un token
 * emès abans que algú fos admin encara diu `member`, i un token emès abans que
 * algú fos retirat encara diu `admin` fins que caduca; la fila és al dia en el
 * moment que el canvi arriba.
 */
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
 * Si encara queden per respondre les preguntes de la primera vegada.
 *
 * L'escola és la que importa: els punts van a una escola, i algú que no ha dit
 * quina és queda invisible en la meitat de l'app. El grau, el curs i el telèfon
 * són útils i poden esperar.
 *
 * «Dit» és la paraula, no «en té una». Algú de fora de les tres escoles respon
 * marcant-se com a `extern`, i des d'aleshores una escola nul·la és una resposta
 * i no una pregunta encara oberta (migració 96). Abans, l'única manera de passar
 * per aquesta porta era inventar-se una escola, i l'inventada comptava.
 */
export function needsOnboarding(profile: MyProfile | null | undefined): boolean {
  return profile?.escola === null && !profile.extern
}

/** `accessOf` sobre el perfil propi: el que els blocs consulten abans de pintar un recompte. */
export function useAccess(): Access {
  const { data: profile } = useMyProfile()
  return accessOf(profile)
}
