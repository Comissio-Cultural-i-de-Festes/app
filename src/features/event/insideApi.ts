import { DbError } from '@/lib/db'
import { supabase } from '@/lib/supabase'

/** Del més nou al més antic. L'ordre el posa `event_inside`, que no diu cap hora. */

export interface Inside {
  readonly user_id: string
  readonly nombre: string
  readonly avatar_url: string | null
}

export const insideKeys = {
  list: (eventId: string) => ['inside', eventId] as const,
}

export async function fetchInside(eventId: string): Promise<Inside[]> {
  const { data, error } = await supabase.rpc('event_inside', { p_event_id: eventId })
  if (error) throw new DbError(error)
  return data
}
