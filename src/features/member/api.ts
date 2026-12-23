import { DbError, unwrapAs } from '@/lib/db'
import type { Abast, EventType } from '@/lib/model'
import { supabase } from '@/lib/supabase'
import type { Streak } from '@/features/profile/streak'

/**
 * El perfil d'un altre soci, amb el que la RLS ja publica i les funcions de la migració 75. Sense
 * desglossament de punts: la `nota` d'un ajust és privada.
 */

export interface MemberNight {
  readonly event_id: string
  readonly starts_at: string
  /** Gairebé sempre null: qui crea una activitat no l'omple. Vegeu `pastNights`. */
  readonly ends_at: string | null
  readonly tipo: EventType
  /** Null mentre la revelació tapi el nom, cosa que a una activitat ja passada
   *  també pot passar: vegeu `fetchMemberNights`. */
  readonly titol: string | null
}

export interface MemberBadge {
  readonly codi: string
  readonly earned_at: string
  readonly event_id: string | null
  readonly titol: string | null
  readonly starts_at: string | null
}

/** No es diu `memberKeys` perquè `junta/membersApi.ts` ja n'exporta un. */
export const sociKeys = {
  nights: (userId: string) => ['member', userId, 'nights'] as const,
  streak: (userId: string) => ['member', userId, 'streak'] as const,
  badges: (userId: string) => ['member', userId, 'badges'] as const,
}

/**
 * Cal filtrar aquí les futures i les reunions de junta: `close_meeting()` posa `asistio` sense
 * mirar la data, i les polítiques d'admin serveixen les reunions.
 * `ends_at` és a `event_details`.
 */
export const NIGHT_COLUMNS =
  'event_id, events!attendances_event_id_fkey(abast, starts_at, tipo, event_details(ends_at), event_title(titulo))'

export async function fetchMemberNights(userId: string): Promise<MemberNight[]> {
  const rows = await unwrapAs<
    {
      event_id: string
      events: {
        abast: Abast
        starts_at: string
        tipo: EventType
        event_details: { ends_at: string | null } | null
        event_title: { titulo: string } | null
      } | null
    }[]
  >(
    supabase
      .from('attendances')
      .select(NIGHT_COLUMNS)
      .eq('user_id', userId)
      .eq('estado', 'asistio'),
  )

  // Fora les reunions de junta, que a la junta la política sí que li serveix.
  return rows
    .filter((r) => r.events !== null && r.events.abast !== 'junta')
    .map((r) => ({
      event_id: r.event_id,
      starts_at: r.events?.starts_at ?? '',
      ends_at: r.events?.event_details?.ends_at ?? null,
      tipo: r.events?.tipo ?? 'actividad',
      titol: r.events?.event_title?.titulo ?? null,
    }))
}

/** Null si la persona ja no és sòcia: la capçalera ja ho diu. */
export async function fetchMemberStreak(userId: string): Promise<Streak | null> {
  const { data, error } = await supabase.rpc('member_streak', { p_user: userId })
  if (error) throw new DbError(error)
  return data as unknown as Streak | null
}

/**
 * `member_badges()` només llegeix: obrir un perfil no reparteix insígnies, a diferència de
 * `my_badges()`.
 */
export async function fetchMemberBadges(userId: string): Promise<MemberBadge[]> {
  const { data, error } = await supabase.rpc('member_badges', { p_user: userId })
  if (error) throw new DbError(error)
  // `returns table` no declara nuls: `MemberBadge` és la forma corregida.
  return data ?? []
}
