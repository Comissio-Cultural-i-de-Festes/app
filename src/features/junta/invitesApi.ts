import { DbError, unwrapAs } from '@/lib/db'
import type { Escola } from '@/lib/model'
import { supabase } from '@/lib/supabase'

/** Les invitacions i qui espera. El codi el crea la base (migració 16). */

export interface InviteRow {
  readonly id: string
  readonly codi: string
  readonly expires_at: string | null
  readonly revoked: boolean
  readonly max_usos: number | null
  readonly created_at: string
  readonly invite_uses: { readonly count: number }[]
}

export interface PendingRow {
  readonly id: string
  readonly nombre: string
  readonly escola: Escola | null
  readonly extern: boolean
  readonly created_at: string
}

export const juntaKeys = {
  invites: () => ['junta', 'invites'] as const,
  pending: () => ['junta', 'pending'] as const,
}

export async function fetchInvites(): Promise<InviteRow[]> {
  return unwrapAs<InviteRow[]>(
    supabase
      .from('invites')
      .select('id, codi, expires_at, revoked, max_usos, created_at, invite_uses(count)')
      .order('created_at', { ascending: false })
      .limit(20),
  )
}

export async function fetchPending(): Promise<PendingRow[]> {
  return unwrapAs<PendingRow[]>(
    supabase
      .from('profiles')
      .select('id, nombre, escola, extern, created_at')
      .eq('estat', 'pendent')
      .order('created_at', { ascending: true }),
  )
}

export function usesOf(invite: InviteRow): number {
  return invite.invite_uses[0]?.count ?? 0
}

/** Només hi ha un codi viu: el més nou que encara funciona. */
export function activeInvite(rows: readonly InviteRow[], now = Date.now()): InviteRow | null {
  return (
    rows.find(
      (r) =>
        !r.revoked &&
        (r.expires_at === null || Date.parse(r.expires_at) > now) &&
        (r.max_usos === null || usesOf(r) < r.max_usos),
    ) ?? null
  )
}

export async function createInvite(expiresAt: Date | null, maxUses: number | null): Promise<void> {
  const { error } = await supabase.rpc('admin_create_invite', {
    ...(expiresAt === null ? {} : { p_expires_at: expiresAt.toISOString() }),
    ...(maxUses === null ? {} : { p_max_usos: maxUses }),
  })
  if (error) throw new DbError(error)
}

export async function revokeInvite(id: string): Promise<void> {
  const { error } = await supabase.rpc('admin_revoke_invite', { p_id: id })
  if (error) throw new DbError(error)
}

export async function setMemberState(userId: string, estat: 'actiu' | 'baixa'): Promise<void> {
  const { error } = await supabase.rpc('admin_set_member_estat', {
    p_user_id: userId,
    p_estat: estat,
  })
  if (error) throw new DbError(error)
}

/**
 * `?codi=` i no un camí: és la forma provada en un iPhone amb l'app instal·lada, passant per
 * l'inici de sessió de Google.
 */
export function inviteLink(code: string, origin = window.location.origin): string {
  return `${origin}/?codi=${encodeURIComponent(code)}`
}
