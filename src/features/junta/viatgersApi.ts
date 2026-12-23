import { DbError, unwrapAs } from '@/lib/db'
import type { AttendanceState } from '@/lib/model'
import { supabase } from '@/lib/supabase'

import type { DadesViatger } from './viatgersCsv'

/**
 * Dades de viatger, només per RPC (migració 90); `admin_dades_viatgers` apunta a `audit_log`.
 * Es demanen amb una mutació i `gcTime: 0` perquè no quedin a la memòria ni es tornin a auditar
 * en recuperar el focus.
 */

export const viatgersKeys = {
  llista: (eventId: string) => ['junta', 'viatgers', eventId] as const,
}

export interface Apuntat {
  readonly user_id: string
  readonly nombre: string
  readonly estado: AttendanceState
  readonly te_dades: boolean
  readonly actualitzat_at: string | null
}

export async function fetchApuntats(eventId: string): Promise<Apuntat[]> {
  return unwrapAs<Apuntat[]>(supabase.rpc('admin_viatgers', { p_event_id: eventId }))
}

/** Torna quantes dades s'han esborrat: zero en marcar-la, les que hi havia en treure-la. */
export async function setDemana(eventId: string, demana: boolean): Promise<number> {
  const { data, error } = await supabase.rpc('admin_set_demana_viatger', {
    p_event_id: eventId,
    p_demana: demana,
  })
  if (error) throw new DbError(error)
  return data
}

export type DadesAmbQui = DadesViatger & { readonly user_id: string }

/** Cada crida queda al registre; `exporta` diu si era per treure el fitxer. */
export async function fetchDades(eventId: string, exporta: boolean): Promise<DadesAmbQui[]> {
  return unwrapAs<DadesAmbQui[]>(
    supabase.rpc('admin_dades_viatgers', { p_event_id: eventId, p_exporta: exporta }),
  )
}
