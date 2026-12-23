import type { Bounds } from '@/features/ranking/api'
import { DbError } from '@/lib/db'
import { supabase } from '@/lib/supabase'

/** Una sola RPC per no tenir cinc estats de càrrega. */

export interface Drifting {
  readonly id: string
  readonly nom: string
  readonly escola: string | null
  readonly curs: number | null
  readonly telefon: string | null
  readonly hi_va_anar: number
  readonly comptaven: number
  readonly ultima: string | null
  readonly ultima_at: string | null
}

export interface AttendancePoint {
  readonly id: string
  readonly titulo: string
  readonly starts_at: string
  readonly tipo: string
  readonly quants: number
}

export interface TypeRow {
  readonly tipo: string
  readonly quantes: number
  readonly mitjana: number
  readonly sempre_plena: boolean
}

export interface SchoolRow {
  readonly escola: string
  readonly socis: number
  readonly actius: number
  readonly punts: number
}

export interface MotiveRow {
  readonly motivo: string
  readonly punts: number
  readonly vegades: number
}

export interface Dashboard {
  readonly despenjats: readonly Drifting[]
  readonly assistencia: readonly AttendancePoint[]
  readonly per_tipus: readonly TypeRow[]
  readonly escoles: readonly SchoolRow[]
  readonly punts_per_motiu: readonly MotiveRow[]
}

export const dashboardKeys = {
  board: (bounds: Bounds) => ['junta', 'dashboard', bounds.from ?? '', bounds.to ?? ''] as const,
}

export async function fetchDashboard(bounds: Bounds): Promise<Dashboard> {
  const { data, error } = await supabase.rpc('admin_dashboard', {
    ...(bounds.from === null ? {} : { p_from: bounds.from }),
    ...(bounds.to === null ? {} : { p_to: bounds.to }),
  })
  if (error) throw new DbError(error)
  return data as unknown as Dashboard
}

/** No s'envia res sol: la junta escriu el missatge. */
export function whatsappHref(telefon: string | null): string | null {
  if (telefon === null) return null
  const digits = telefon.replace(/[^\d+]/g, '').replace(/^\+/, '')
  if (digits === '') return null
  // `wa.me` vol el prefix, i sense obre el xat d'un número d'un altre país.
  const spanish = /^[67]\d{8}$/.test(digits) && !telefon.trim().startsWith('+')
  return `https://wa.me/${spanish ? '34' : ''}${digits}`
}
