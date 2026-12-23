import { DbError, unwrapAs } from '@/lib/db'
import { supabase } from '@/lib/supabase'

/** Els punts es donen a l'instant; els metres de cada fitxatge es revisen després, a mà. */

export interface CheckinRow {
  readonly user_id: string
  readonly nombre: string
  readonly avatar_url: string | null
  readonly checked_in_at: string | null
  readonly checkin_via: 'qr' | 'ubicacio' | 'manual' | null
  readonly checkin_dist_m: number | null
  readonly checkin_precisio_m: number | null
  readonly was_registered: boolean | null
  readonly pagado: boolean | null
  /** Quan va arribar al servidor; `checked_in_at` és l'hora que en diu el mòbil. */
  readonly arribat_at: string | null
}

export const checkinKeys = {
  list: (eventId: string) => ['junta', 'checkins', eventId] as const,
}

export async function fetchCheckins(eventId: string): Promise<CheckinRow[]> {
  return unwrapAs<CheckinRow[]>(supabase.rpc('admin_checkins', { p_event_id: eventId }).select('*'))
}

/** `admin_undo_checkin` (migració 23): treu els punts, torna l'estat d'abans i ho apunta. */
export async function undoCheckin(eventId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_undo_checkin', {
    p_event_id: eventId,
    p_user_id: userId,
  })
  if (error) throw new DbError(error)
}
