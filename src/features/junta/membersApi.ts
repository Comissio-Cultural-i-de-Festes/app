import { DbError, unwrapAs } from '@/lib/db'
import type { Escola, MemberRole } from '@/lib/model'
import { supabase } from '@/lib/supabase'

/**
 * Tothom que és o ha estat a l'associació.
 *
 * `pendent` és deliberadament absent: aquestes persones són feina de la
 * pantalla d'invitacions, on aprovar algú és tot el sentit i hi ha una frase
 * que explica què no poden fer mentre esperen. Mostrar-les aquí també seria
 * dos llocs on aprovar, que es desviarien l'un de l'altre.
 */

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
