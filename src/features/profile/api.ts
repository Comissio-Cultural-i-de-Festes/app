import { DbError, unwrap, unwrapAs } from '@/lib/db'
import { AVATARS, avatarImage, keepOnly, uploadAvatar } from '@/lib/storage'
import { supabase } from '@/lib/supabase'

import type { Hores } from './hores'
import type { Streak } from './streak'

/**
 * D'on han sortit els punts, i què ha passat últimament.
 *
 * Tots dos llegeixen `points_log`, que cada soci pot llegir només per a ell
 * mateix i per a ningú més. El desglossament es calcula aquí i no a SQL: són
 * una dotzena de files, agrupar-les al client no costa res, i una vista seria
 * una cosa més els privilegis de la qual s'han d'encertar.
 */

/**
 * `avis` i `avis_retirat` (migració 73) els escriuen `avisa()` i `retira_avis()`, no
 * `award_points`, i poden deixar un motiu en negatiu.
 */
export type PointMotive =
  | 'asistencia'
  | 'montaje'
  | 'trajo_gente'
  | 'propuso'
  | 'conduir'
  | 'manual'
  | 'avis'
  | 'avis_retirat'

export interface PointRow {
  readonly id: string
  readonly motivo: PointMotive
  readonly puntos: number
  readonly created_at: string
  readonly nota: string | null
  /**
   * Des de la migració 44 el títol viu a `event_title` i s'hi arriba amb un
   * salt més, perquè `points_log` no hi té clau forana: hi arriba per
   * `events`. Si l'esdeveniment encara no està revelat, la política deixa la
   * fila fora i això és null —el registre de punts d'una festa que encara no
   * es pot dir surt amb el motiu i no amb el nom.
   */
  readonly events: { readonly event_title: { readonly titulo: string } | null } | null
}

export const profileScreenKeys = {
  points: (userId: string) => ['profile', 'points', userId] as const,
  attended: (userId: string) => ['profile', 'attended', userId] as const,
  streak: (userId: string) => ['profile', 'streak', userId] as const,
  hores: (userId: string) => ['profile', 'hores', userId] as const,
}

/**
 * No es desa enlloc perquè un fitxatge desfet la desquadraria; la regla és a
 * `private.streak_rows()`.
 */
export async function fetchStreak(): Promise<Streak> {
  const { data, error } = await supabase.rpc('my_streak')
  if (error) throw new DbError(error)
  return data as unknown as Streak
}

/** Calculades al servidor (`private.minuts_persona`) i filtrades per `auth.uid()`. */
export async function fetchHores(): Promise<Hores> {
  const { data, error } = await supabase.rpc('my_hores')
  if (error) throw new DbError(error)
  return data as unknown as Hores
}

/**
 * El filtre no és opcional: a la junta la RLS li deixa llegir tot el llibre major.
 * També la fa servir la fitxa de junta.
 */
/** Exportada perquè qui suma les files sàpiga que la llista pot estar tallada. */
export const LIMIT_PUNTS = 200

export async function fetchPointsOf(userId: string): Promise<PointRow[]> {
  return unwrapAs<PointRow[]>(
    supabase
      .from('points_log')
      .select('id, motivo, puntos, created_at, nota, events(event_title(titulo))')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(LIMIT_PUNTS),
  )
}

/** Quants esdeveniments a què has anat de veritat. Comptats, no llistats. */
export async function fetchAttendedCount(userId: string): Promise<number> {
  const { count, error } = await supabase
    .from('attendances')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('estado', 'asistio')

  if (error) throw new DbError(error)
  return count ?? 0
}

export interface MotiveTotal {
  readonly motivo: PointMotive
  readonly punts: number
  readonly vegades: number
}

/** Un motiu que suma zero o menys també s'ensenya. */
export function byMotive(rows: readonly PointRow[]): MotiveTotal[] {
  const totals = new Map<PointMotive, MotiveTotal>()

  for (const row of rows) {
    const seen = totals.get(row.motivo)
    totals.set(row.motivo, {
      motivo: row.motivo,
      punts: (seen?.punts ?? 0) + row.puntos,
      vegades: (seen?.vegades ?? 0) + 1,
    })
  }

  return [...totals.values()].sort((a, b) => b.punts - a.punts)
}

export async function setHideFromRanking(userId: string, hidden: boolean): Promise<void> {
  await unwrap(
    supabase.from('profiles').update({ hide_from_ranking: hidden }).eq('id', userId).select('id'),
  )
}

/**
 * `update` directe: la barrera són els grants i `profiles_guard()`. El `.select('id')`
 * detecta zero files. `instagram` s'envia també quan és null, per poder-lo treure.
 */
export async function setMyNameAndInstagram(
  userId: string,
  nombre: string,
  instagram: string | null,
): Promise<void> {
  await unwrap(
    supabase.from('profiles').update({ nombre, instagram }).eq('id', userId).select('id'),
  )
}

/**
 * Primer l'objecte i després la columna. L'anterior s'esborra sense esperar; si falla,
 * ho fa l'escombrada (migració 91).
 */
export async function setMyPhoto(userId: string, file: Blob): Promise<void> {
  const body = await avatarImage(file)
  const path = await uploadAvatar(body, userId)
  await unwrap(supabase.from('profiles').update({ avatar_url: path }).eq('id', userId).select('id'))
  void keepOnly(AVATARS, userId, path)
}

/** La de Google, que ja és a `user_metadata` des que la persona va entrar. */
export async function revertToGooglePhoto(userId: string): Promise<void> {
  const { data } = await supabase.auth.getUser()
  const meta = data.user?.user_metadata ?? {}
  const picture =
    typeof meta.avatar_url === 'string' && meta.avatar_url !== ''
      ? meta.avatar_url
      : typeof meta.picture === 'string' && meta.picture !== ''
        ? meta.picture
        : null

  // Sense res a `user_metadata` no es pot tornar enrere, i posar null seria
  // treure-la en comptes de recuperar-la —que és una altra acció, amb el seu
  // propi botó. Passa amb els comptes creats per correu.
  if (picture === null) throw new Error('no google picture')
  await unwrap(
    supabase.from('profiles').update({ avatar_url: picture }).eq('id', userId).select('id'),
  )
  // La de Google no viu al bucket, o sigui que tot el que hi ha a la carpeta sobra.
  void keepOnly(AVATARS, userId, null)
}

/** Primer la columna: si falla l'esborrat, la foto ja no es veu. */
export async function clearMyPhoto(userId: string): Promise<void> {
  await unwrap(supabase.from('profiles').update({ avatar_url: null }).eq('id', userId).select('id'))
  // Esperat, a diferència de canviar-la: aquí treure-la és la funció.
  await keepOnly(AVATARS, userId, null)
}
