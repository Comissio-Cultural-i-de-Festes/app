import { useQuery } from '@tanstack/react-query'

import { titleIsHidden } from '@/features/event/title'
import { horizonIso } from '@/features/home/api'
import { alCartell } from '@/features/home/finestra'
import { useUserId } from '@/features/session/useUserId'
import { unwrapAs } from '@/lib/db'
import type { EventRow } from '@/lib/schema'
import { supabase } from '@/lib/supabase'

const COLUMNS =
  'id, titulo, tipo, starts_at, teaser, reveal_at, revelat, plazas, precio_cents, ' +
  'puntos, published, cal_confirmacio, te_cotxes, descripcion, ubicacion, ends_at, cover_url, ' +
  'transport_info, abast, tancada_at, acta'

const myEventsKeys = {
  mine: (userId: string, horizon: string) => ['profile', 'calendar', userId, horizon] as const,
}

async function fetchMine(horizon: string, userId: string): Promise<EventRow[]> {
  // `.eq('user_id', …)` i no confiar en la RLS: `att_select_public_si` deixa
  // llegir els «sí» de TOTHOM a posta, perquè la llista de qui ve és pública.
  // Sense el filtre, aquesta funció no baixava el calendari de qui la prem
  // sinó el de tota l'associació.
  const rows = await unwrapAs<{ readonly event_id: string }[]>(
    supabase
      .from('attendances')
      .select('event_id')
      .eq('user_id', userId)
      .in('estado', ['si', 'asistio']),
  )
  const ids = rows.map((r) => r.event_id)
  if (ids.length === 0) return []

  return unwrapAs<EventRow[]>(
    supabase
      .from('events_public')
      .select(COLUMNS)
      .in('id', ids)
      .eq('published', true)
      // Pel final i no per l'inici: un cap de setmana encara és teu mentre hi ets.
      .or(alCartell(horizon))
      .order('starts_at'),
  )
}

/**
 * Els plans que venen i als quals he dit que sí.
 *
 * Els fan servir dos llocs del perfil: les tires per arrencar i la fila que els
 * baixa tots al calendari.
 */
export function useMyEvents() {
  const userId = useUserId()
  const horizon = horizonIso()
  const mine = useQuery({
    queryKey: myEventsKeys.mine(userId, horizon),
    queryFn: () => fetchMine(horizon, userId),
  })
  return {
    isPending: mine.isPending,
    events: (mine.data ?? []).filter((e) => !titleIsHidden(e.titulo)),
  }
}
