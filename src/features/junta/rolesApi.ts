import { DbError, unwrapAs } from '@/lib/db'
import type { Escola, MemberRole } from '@/lib/model'
import { supabase } from '@/lib/supabase'

/**
 * Qui la porta. Un canvi de rol invalida també `memberKeys`: `/junta/socis` té el rol a
 * les mateixes files de `profiles`.
 */

export interface RoleRow {
  readonly id: string
  readonly nombre: string
  readonly avatar_url: string | null
  readonly escola: Escola | null
  readonly role: MemberRole
}

export const roleKeys = {
  admins: () => ['junta', 'admins'] as const,
  members: () => ['junta', 'members'] as const,
  changes: () => ['junta', 'roleChanges'] as const,
}

const COLUMNS = 'id, nombre, avatar_url, escola, role'

/** Qui porta l'associació ara mateix, owner inclòs. */
export async function fetchAdmins(): Promise<RoleRow[]> {
  return unwrapAs<RoleRow[]>(
    supabase
      .from('profiles')
      .select(COLUMNS)
      .in('role', ['admin', 'owner'])
      .eq('estat', 'actiu')
      .order('nombre'),
  )
}

/** Els socis actius que encara no porten res. */
export async function fetchMembers(): Promise<RoleRow[]> {
  return unwrapAs<RoleRow[]>(
    supabase
      .from('profiles')
      .select(COLUMNS)
      .eq('role', 'member')
      .eq('estat', 'actiu')
      .order('nombre'),
  )
}

export async function setRole(userId: string, role: MemberRole): Promise<void> {
  const { error } = await supabase.rpc('admin_set_member_role', {
    p_user_id: userId,
    p_role: role,
  })
  if (error) throw new DbError(error)
}

/** En una sola crida, per no quedar amb dos owners o cap (migració 43). */
export async function transferOwner(userId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_transfer_owner', { p_user_id: userId })
  if (error) throw new DbError(error)
}

export interface RoleChange {
  readonly id: string
  readonly accio: string
  readonly created_at: string
  /** Qui ho va fer, o null si el compte ja no hi és: `actor_id` és `set null`. */
  readonly actor: string | null
  /** A qui, resolt a un nom quan es pot. */
  readonly target: string | null
  readonly to: MemberRole | null
}

interface AuditRoleRow {
  readonly id: string
  readonly accio: string
  readonly target_id: string | null
  readonly detall: { readonly a?: string } | null
  readonly created_at: string
  readonly profiles: { readonly nombre: string } | null
}

/**
 * Els últims canvis de rol. Els noms van en una segona consulta perquè `audit_log.target_id` no és
 * clau forana. Un nom que no es resol queda `null` i la línia surt igual.
 */
export async function fetchRoleChanges(): Promise<RoleChange[]> {
  const rows = await unwrapAs<AuditRoleRow[]>(
    supabase
      .from('audit_log')
      .select('id, accio, target_id, detall, created_at, profiles!audit_log_actor_id_fkey(nombre)')
      .in('accio', ['set_role', 'transfer_owner'])
      .order('created_at', { ascending: false })
      .limit(4),
  )

  const ids = [...new Set(rows.map((r) => r.target_id).filter((id): id is string => id !== null))]
  const names = new Map<string, string>()
  if (ids.length > 0) {
    const people = await unwrapAs<{ readonly id: string; readonly nombre: string }[]>(
      supabase.from('profiles').select('id, nombre').in('id', ids),
    )
    for (const p of people) names.set(p.id, p.nombre)
  }

  return rows.map((r) => ({
    id: r.id,
    accio: r.accio,
    created_at: r.created_at,
    actor: r.profiles?.nombre ?? null,
    target: r.target_id === null ? null : (names.get(r.target_id) ?? null),
    to:
      r.accio === 'transfer_owner'
        ? 'owner'
        : r.detall?.a === 'admin' || r.detall?.a === 'member' || r.detall?.a === 'owner'
          ? r.detall.a
          : null,
  }))
}
