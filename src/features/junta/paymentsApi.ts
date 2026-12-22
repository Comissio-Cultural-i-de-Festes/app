import { DbError, unwrapAs } from '@/lib/db'
import type { Escola } from '@/lib/model'
import { supabase } from '@/lib/supabase'

/** El pagament es fa fora de l'app; aquí només es marca. */

export interface AttendeeRow {
  readonly id: string
  readonly user_id: string
  readonly pagado: boolean
  readonly estado: string
  readonly profiles: {
    readonly nombre: string
    readonly avatar_url: string | null
    readonly escola: Escola | null
    readonly extern: boolean
    readonly curs: number | null
  } | null
}

export const paymentKeys = {
  attendees: (eventId: string) => ['junta', 'payments', eventId] as const,
  queue: (eventId: string) => ['junta', 'queue', eventId] as const,
  requests: (eventId: string) => ['junta', 'requests', eventId] as const,
}

/**
 * Tothom que ha dit que sí, i si ha pagat.
 *
 * L'embed anomena la seva clau forana. `attendances` arriba a `profiles` dues
 * vegades: una com a soci i una com a qui el va fitxar. Un `profiles(...)`
 * sense qualificar torna com a PGRST201 en lloc d'una suposició.
 */
export async function fetchAttendees(eventId: string): Promise<AttendeeRow[]> {
  return unwrapAs<AttendeeRow[]>(
    supabase
      .from('attendances')
      .select(
        'id, user_id, pagado, estado, profiles!attendances_user_id_fkey(nombre, avatar_url, escola, extern, curs)',
      )
      .eq('event_id', eventId)
      .in('estado', ['si', 'asistio'])
      .order('created_at', { ascending: true }),
  )
}

/**
 * La llista d'espera, per l'ordre en què la gent s'hi va apuntar.
 *
 * Només la junta veu mai qui és a la cua i en quin ordre: un soci veu la seva
 * pròpia posició i un total, i res sobre ningú més.
 */
export async function fetchQueue(eventId: string): Promise<AttendeeRow[]> {
  return unwrapAs<AttendeeRow[]>(
    supabase
      .from('attendances')
      .select(
        'id, user_id, pagado, estado, profiles!attendances_user_id_fkey(nombre, avatar_url, escola, extern, curs)',
      )
      .eq('event_id', eventId)
      .eq('estado', 'espera')
      .order('created_at', { ascending: true }),
  )
}

/**
 * `att_update_admin` ja ho permet; la protecció contra saltar la cua és a la política
 * del soci.
 */
export async function letInFromQueue(attendanceId: string): Promise<void> {
  const { error } = await supabase
    .from('attendances')
    .update({ estado: 'si' })
    .eq('id', attendanceId)
  if (error) throw new DbError(error)
}

export async function setPaid(attendanceId: string, pagado: boolean): Promise<void> {
  const { error } = await supabase.rpc('admin_set_paid', {
    p_attendance_id: attendanceId,
    p_pagado: pagado,
  })
  if (error) throw new DbError(error)
}

/** Sense numerar: la junta tria, no és per ordre d’arribada. */
export async function fetchRequests(eventId: string): Promise<AttendeeRow[]> {
  return unwrapAs<AttendeeRow[]>(
    supabase
      .from('attendances')
      .select(
        'id, user_id, pagado, estado, profiles!attendances_user_id_fkey(nombre, avatar_url, escola, extern, curs)',
      )
      .eq('event_id', eventId)
      .eq('estado', 'sollicitat')
      .order('created_at', { ascending: true }),
  )
}

/** Què ha retornat la decisió. `sense_places` és una resposta, no una falta. */
export type Decision = 'si' | 'rebutjat' | 'sense_places' | 'no_demanat'

export async function decideRequest(
  eventId: string,
  userId: string,
  accepta: boolean,
): Promise<Decision> {
  const { data, error } = await supabase.rpc('admin_decide_attendance', {
    p_event_id: eventId,
    p_user_id: userId,
    p_accepta: accepta,
  })
  if (error) throw new DbError(error)
  return (data as unknown as { estat: Decision }).estat
}
