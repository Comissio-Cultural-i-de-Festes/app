import { DbError, unwrapAs } from '@/lib/db'
import { supabase } from '@/lib/supabase'

/**
 * Les reunions. A diferència d'una festa, es veu qui no hi ve i qui no ha contestat.
 * `meeting_roster` tria la llista segons l'àmbit i comprova qui la demana.
 */

/** `pendent` no és a `attendances.estado`: el posa la funció a qui no ha contestat. */
export type MeetingState = 'asistio' | 'si' | 'no' | 'potser' | 'pendent'

export interface RosterRow {
  readonly user_id: string
  readonly nombre: string
  readonly avatar_url: string | null
  readonly estado: MeetingState
}

export const meetingKeys = {
  roster: (eventId: string) => ['meeting', eventId, 'roster'] as const,
  list: () => ['junta', 'meetings'] as const,
}

export async function fetchRoster(eventId: string): Promise<RosterRow[]> {
  return unwrapAs<RosterRow[]>(supabase.rpc('meeting_roster', { p_event_id: eventId }))
}

export interface CloseResult {
  readonly hi_eren: number
  readonly punts: number
}

/**
 * Tanca la reunió en una sola crida, perquè no quedi amb la meitat de la gent pagada. L'acta
 * s'envia sempre: des de la migració 62, ometre-la vol dir «no la toquis» i buida l'esborra.
 */
export async function closeMeeting(
  eventId: string,
  userIds: readonly string[],
  acta: string,
): Promise<CloseResult> {
  const { data, error } = await supabase.rpc('admin_close_meeting', {
    p_event_id: eventId,
    p_user_ids: [...userIds],
    p_acta: acta.trim(),
  })
  if (error) throw new DbError(error)
  return data as unknown as CloseResult
}
