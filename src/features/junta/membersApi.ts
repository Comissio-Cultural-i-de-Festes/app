import { DbError, unwrapAs } from '@/lib/db'
import type { Escola, MemberRole } from '@/lib/model'
import { supabase } from '@/lib/supabase'

/** Sense `pendent`: aquests s'aproven a Invitacions. */

export interface MemberRow {
  readonly id: string
  readonly nombre: string
  readonly avatar_url: string | null
  readonly escola: Escola | null
  readonly extern: boolean
  readonly curs: number | null
  readonly grau: string | null
  readonly estat: string
  readonly role: MemberRole
}

export const memberKeys = {
  list: () => ['junta', 'socis'] as const,
  telefons: () => ['junta', 'socis', 'telefons'] as const,
}

export async function fetchAllMembers(): Promise<MemberRow[]> {
  return unwrapAs<MemberRow[]>(
    supabase
      .from('profiles')
      .select('id, nombre, avatar_url, escola, extern, curs, grau, estat, role')
      .in('estat', ['actiu', 'baixa'])
      .order('nombre'),
  )
}

export interface TelefonRepetit {
  /** Els nou últims dígits, que és el que comparen els avisos pendents. */
  readonly telefon_9: string
  readonly user_id: string
  readonly nombre: string
  readonly avatar_url: string | null
  readonly estat: string
}

/** Els socis que comparteixen telèfon, un grup per número. */
export async function fetchSharedPhones(): Promise<
  { readonly telefon: string; readonly socis: readonly TelefonRepetit[] }[]
> {
  const { data, error } = await supabase.rpc('admin_shared_phones')
  if (error) throw new DbError(error)
  const grups = new Map<string, TelefonRepetit[]>()
  for (const fila of data) {
    grups.set(fila.telefon_9, [...(grups.get(fila.telefon_9) ?? []), fila])
  }
  return [...grups].map(([telefon, socis]) => ({ telefon, socis }))
}

/**
 * Fer sortir algú de l'associació, o tornar-lo a fer entrar.
 *
 * La RPC és l'única via: es nega a deixar l'associació sense un propietari
 * actiu, que és l'estat que ningú de dins de l'app podria desfer.
 */
export async function setMemberEstat(userId: string, estat: 'actiu' | 'baixa'): Promise<void> {
  const { error } = await supabase.rpc('admin_set_member_estat', {
    p_user_id: userId,
    p_estat: estat,
  })
  if (error) throw new DbError(error)
}
