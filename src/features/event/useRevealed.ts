import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { DbError, unwrapAs } from '@/lib/db'
import type { EventRow } from '@/lib/schema'
import { supabase } from '@/lib/supabase'

import { eventKeys } from './api'
import { titleIsHidden } from './title'

/**
 * El que es va revelar mentre no miraves, si ho havies demanat.
 *
 * LA XARXA DE SEGURETAT D'«AVISA'M». El botó promet dues coses, i només una depèn
 * d'una notificació. La que s'ha de complir sempre és la segona —seràs dels
 * primers a saber-ho— perquè el push es perd: el permís es denega, el telèfon
 * està en silenci, iOS descarta la subscripció al cap d'unes setmanes.
 *
 * TRES COSES QUE JA ES GUARDEN i cap estat nou al servidor: hi ha una fila teva a
 * `event_interest`, l'esdeveniment ja està revelat, i encara no has contestat.
 */

const COLUMNS =
  'id, titulo, tipo, starts_at, teaser, reveal_at, revelat, plazas, precio_cents, ' +
  'puntos, published, cal_confirmacio, te_cotxes, descripcion, ubicacion, ends_at, cover_url, ' +
  'transport_info, abast, tancada_at, acta'

/**
 * La funció torna identificadors i la vista la resta: per a un esdeveniment
 * revelat, `events_public` ja dóna el títol. Dues peticions i no una, perquè
 * `event_interest` no es pot llegir des del client i `events_public` sí.
 */
async function fetchRevealed(): Promise<EventRow[]> {
  const { data, error } = await supabase.rpc('my_revealed_interests')
  // `DbError` i no l'error cru: `errorKey()` només sap classificar els seus.
  if (error) throw new DbError(error)
  const ids = data ?? []
  if (ids.length === 0) return []

  return unwrapAs<EventRow[]>(
    supabase.from('events_public').select(COLUMNS).in('id', ids).order('starts_at'),
  )
}

/**
 * El pla que toca destapar, i que es queda on és mentre la pantalla segueix
 * oberta: contestar-lo el treu de la llista del servidor, i sense això el cartell
 * que acabes de respondre desapareixeria de sota del resguard.
 */
export function useRevealed(): EventRow | null {
  const revealed = useQuery({ queryKey: eventKeys.revealed(), queryFn: fetchRevealed })
  const first = revealed.data?.find((e) => !titleIsHidden(e.titulo)) ?? null
  const [kept, setKept] = useState(first)
  if (kept === null && first !== null) setKept(first)
  return kept ?? first
}
