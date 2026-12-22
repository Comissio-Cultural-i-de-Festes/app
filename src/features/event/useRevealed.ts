import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { DbError, unwrapAs } from '@/lib/db'
import type { EventRow } from '@/lib/schema'
import { supabase } from '@/lib/supabase'

import { eventKeys } from './api'
import { titleIsHidden } from './title'

/**
 * Recupera el que s'havia demanat amb «Avisa'm» i no s'ha contestat: el push es pot
 * perdre.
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
 * Es queda fix mentre la pantalla és oberta: en contestar-lo surt de la llista i el
 * cartell desapareixeria.
 */
export function useRevealed(): EventRow | null {
  const revealed = useQuery({ queryKey: eventKeys.revealed(), queryFn: fetchRevealed })
  const first = revealed.data?.find((e) => !titleIsHidden(e.titulo)) ?? null
  const [kept, setKept] = useState(first)
  if (kept === null && first !== null) setKept(first)
  return kept ?? first
}
