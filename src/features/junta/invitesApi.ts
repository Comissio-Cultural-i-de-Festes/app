import { DbError, unwrapAs } from '@/lib/db'
import type { Escola } from '@/lib/model'
import { supabase } from '@/lib/supabase'

/**
 * Les invitacions, i la gent que espera darrere.
 *
 * El codi en si el crea la base de dades: abans el client l'havia d'inventar i
 * després gestionar una violació d'unicitat que no esperava. Tant crear com
 * revocar deixen una fila d'auditoria. Vegeu la migració 16.
 */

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

/**
 * L'únic codi que és viu ara mateix.
 *
 * «Un codi per grup i prou» és tot el model: una sola cadena per enganxar, i
 * invalidar-la és una acció en lloc d'una auditoria de quin dels nou codis es
 * va filtrar. Així que el més nou que encara funciona és el que mostra la
 * pantalla, i la resta és historial.
 */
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
 * L'enllaç que s'enganxa al grup.
 *
 * Un paràmetre de consulta i no un camí, a propòsit. La invitació ha de
 * sobreviure a un viatge d'anada i tornada per l'inici de sessió amb Google, i
 * `?codi=` és la forma que es va provar de punta a punta en un iPhone real des
 * d'una app instal·lada. El prototip dibuixa un `comi.example/ABC-123` més bonic;
 * un enllaç més bonic no val la pena tornar a provar el flux que ningú no pot
 * depurar de forma remota.
 */
export function inviteLink(code: string, origin = window.location.origin): string {
  return `${origin}/?codi=${encodeURIComponent(code)}`
}
