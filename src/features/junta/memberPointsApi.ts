import { DbError, unwrapAs } from '@/lib/db'
import { rpc, supabase } from '@/lib/supabase'

/**
 * Els punts d'una persona vistos per la junta. S'escriu només per `award_points`: `points_log` és
 * append-only (migració 07) i una correcció és una fila nova.
 */

/** Un esdeveniment al qual es pot penjar l'ajust, si es vol penjar a algun. */
export interface AjustEvent {
  readonly id: string
  readonly titulo: string | null
  readonly starts_at: string
}

export const memberPointsKeys = {
  events: () => ['junta', 'soci', 'esdeveniments'] as const,
}

/**
 * Esdeveniments passats on es pot penjar un ajust, reunions incloses. Les d'àmbit junta no: el
 * disparador `no_points_from_junta_meetings` (migració 48) les refusa amb 22023. Es filtra aquí
 * perquè `events_public` les ha de continuar servint.
 */
export async function fetchAjustEvents(limit = 25): Promise<AjustEvent[]> {
  return unwrapAs<AjustEvent[]>(
    supabase
      .from('events_public')
      .select('id, titulo, starts_at')
      .lte('starts_at', new Date().toISOString())
      .neq('abast', 'junta')
      .order('starts_at', { ascending: false })
      .limit(limit),
  )
}

export interface Ajust {
  readonly userId: string
  readonly punts: number
  readonly nota: string
  /** Null quan l'ajust no penja de cap esdeveniment, que és el cas normal. */
  readonly eventId: string | null
  /** El mateix en reintentar, perquè la base no el sumi dues vegades. */
  readonly requestId: string
}

/**
 * La nota és obligatòria (migració 72). `rpc()` sense tipar perquè el tipus generat no admet `null`
 * a `p_event_id`.
 */
export async function adjustPoints(ajust: Ajust): Promise<void> {
  const { error } = await rpc<string>('award_points', {
    p_user_id: ajust.userId,
    p_event_id: ajust.eventId,
    p_motivo: 'manual',
    p_puntos: ajust.punts,
    p_nota: ajust.nota,
    p_client_request_id: ajust.requestId,
  })
  if (error) throw new DbError(error)
}
