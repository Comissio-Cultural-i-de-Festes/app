import { DbError, unwrapAs } from '@/lib/db'
import { supabase } from '@/lib/supabase'

import type { FilaViatger } from './viatger'

/**
 * Directe a la taula: la política de la migració 90 és `user_id = auth.uid()`. Són dades personals
 * i no es guarden al mòbil. Sense `upsert`: `event_id` i `user_id` no tenen grant d'UPDATE (42501).
 */

/**
 * La persona va dins de la clau: en un mòbil compartit, B veuria i desaria com a seu el document
 * d'A.
 */
export const viatgerKeys = {
  totes: (eventId: string) => ['event', eventId, 'viatger'] as const,
  demana: (eventId: string) => ['event', eventId, 'viatger', 'demana'] as const,
  meves: (eventId: string, userId: string) =>
    ['event', eventId, 'viatger', 'meves', userId] as const,
  marca: (eventId: string, userId: string) =>
    ['event', eventId, 'viatger', 'marca', userId] as const,
}

const COLUMNES =
  'nom, cognom1, cognom2, sexe, tipus_document, numero_document, numero_suport, ' +
  'nacionalitat, data_naixement, adreca, localitat, pais, telefon_emergencia, updated_at'

export type MevesDades = FilaViatger & { readonly updated_at: string }

/** Es llegeix d'`events` perquè la columna no és a `events_public` (migració 90). */
export async function fetchDemanaViatger(eventId: string): Promise<boolean> {
  const rows = await unwrapAs<{ demana_viatger: boolean }[]>(
    supabase.from('events').select('demana_viatger').eq('id', eventId).limit(1),
  )
  return rows[0]?.demana_viatger ?? false
}

export async function fetchMevesDades(eventId: string, userId: string): Promise<MevesDades | null> {
  const rows = await unwrapAs<MevesDades[]>(
    supabase
      .from('dades_viatger')
      .select(COLUMNES)
      .eq('event_id', eventId)
      .eq('user_id', userId)
      .limit(1),
  )
  return rows[0] ?? null
}

/**
 * Primer UPDATE i, si no toca cap fila, INSERT: la fila es pot haver esborrat entretant, i un
 * UPDATE buit no dona error.
 */
/** Només el que necessita la fitxa: les dades no surten de la base fins que s'obre el formulari. */
export async function fetchMevaMarca(
  eventId: string,
  userId: string,
): Promise<{ readonly updated_at: string } | null> {
  const rows = await unwrapAs<{ updated_at: string }[]>(
    supabase
      .from('dades_viatger')
      .select('updated_at')
      .eq('event_id', eventId)
      .eq('user_id', userId)
      .limit(1),
  )
  return rows[0] ?? null
}

export async function desaMevesDades(
  eventId: string,
  userId: string,
  fila: FilaViatger,
): Promise<void> {
  const editades = await unwrapAs<unknown[]>(
    supabase
      .from('dades_viatger')
      .update(fila)
      .eq('event_id', eventId)
      .eq('user_id', userId)
      .select('user_id'),
  )
  if (editades.length > 0) return

  const { error } = await supabase
    .from('dades_viatger')
    .insert({ event_id: eventId, user_id: userId, ...fila })
  if (error) throw new DbError(error)
}

export async function esborraMevesDades(eventId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('dades_viatger')
    .delete()
    .eq('event_id', eventId)
    .eq('user_id', userId)
  if (error) throw new DbError(error)
}
