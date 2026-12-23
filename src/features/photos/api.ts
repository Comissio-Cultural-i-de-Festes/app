import { DbError, unwrapAs } from '@/lib/db'
import { DOOR_PHOTOS, keepOnly, removeObjects, uploadDoorPhoto } from '@/lib/storage'
import { supabase } from '@/lib/supabase'

/**
 * `my_photos()` torna totes les nits fitxades, amb foto o sense, per poder ensenyar el
 * cas «cap».
 */

export interface Night {
  readonly event_id: string
  readonly titulo: string
  readonly starts_at: string
  readonly entry_photo_url: string | null
  readonly exit_photo_url: string | null
  readonly checked_in_at: string | null
  readonly exit_photo_at: string | null
}

export const photoKeys = {
  nights: () => ['photos', 'nights'] as const,
  /** El «ara no» de la targeta de sortida, que viu a localStorage. */
  exitDismissed: (eventId: string) => ['photos', 'exitDismissed', eventId] as const,
}

export async function fetchNights(): Promise<Night[]> {
  return unwrapAs<Night[]>(supabase.rpc('my_photos').select('*'))
}

export function pathsOf(nights: readonly Night[]): string[] {
  return nights.flatMap((n) =>
    [n.entry_photo_url, n.exit_photo_url].filter((p): p is string => p !== null),
  )
}

/** Quin dels tres casos dels dibuixos és aquesta nit. */
export type NightShape = 'both' | 'entryOnly' | 'neither'

export function shapeOf(night: Night): NightShape {
  if (night.entry_photo_url !== null && night.exit_photo_url !== null) return 'both'
  if (night.exit_photo_url !== null || night.entry_photo_url !== null) return 'entryOnly'
  return 'neither'
}

/**
 * Primer es puja i després s'apunta la fila; si falla, l'objecte s'esborra. La
 * substituïda també (l'escombrada diària recull el que quedi, migració 91).
 */
export async function saveExitPhoto(eventId: string, userId: string, photo: Blob): Promise<void> {
  const path = await uploadDoorPhoto(photo, 'sortida', eventId, userId)

  const { data, error } = await supabase.rpc('set_exit_photo', {
    p_event_id: eventId,
    p_path: path,
  })
  if (error) {
    await supabase.storage.from(DOOR_PHOTOS).remove([path])
    throw new DbError(error)
  }

  const verdict = (data as { estat?: string } | null)?.estat
  if (verdict !== 'desada') {
    await supabase.storage.from(DOOR_PHOTOS).remove([path])
    throw new Error(verdict ?? 'unknown')
  }

  void keepOnly(DOOR_PHOTOS, `sortida/${eventId}/${userId}`, path)
}

/** Com la de sortida: puja, apunta la fila i esborra la que substitueix. */
export async function saveEntryPhoto(eventId: string, userId: string, photo: Blob): Promise<void> {
  const path = await uploadDoorPhoto(photo, 'entrada', eventId, userId)

  const { data, error } = await supabase.rpc('set_entry_photo', {
    p_event_id: eventId,
    p_path: path,
  })
  if (error) {
    await supabase.storage.from(DOOR_PHOTOS).remove([path])
    throw new DbError(error)
  }

  const verdict = (data as { estat?: string } | null)?.estat
  if (verdict !== 'desada') {
    await supabase.storage.from(DOOR_PHOTOS).remove([path])
    throw new Error(verdict ?? 'unknown')
  }

  void keepOnly(DOOR_PHOTOS, `entrada/${eventId}/${userId}`, path)
}

/**
 * Oblidar-ne una. La fila deixa anar primer i el fitxer després: l'altre ordre
 * deixa un moment en què el díptic apunta a una cosa que ja no hi és, cosa que
 * dibuixa una imatge trencada en lloc del «fes-ne una» que hauria de mostrar.
 */
export async function removeExitPhoto(eventId: string): Promise<void> {
  const { data, error } = await supabase.rpc('clear_exit_photo', { p_event_id: eventId })
  if (error) throw new DbError(error)

  const path = (data as { cami?: string } | null)?.cami
  // Via `removeObjects`, així que la seva URL signada surt de la memòria cau.
  // Un error encara no és cosa d'aquesta pantalla: la fila ja s'ha desprès, i
  // la neteja diària s'emporta el que quedi.
  if (typeof path === 'string' && path !== '') {
    await removeObjects(DOOR_PHOTOS, [path]).catch(() => [])
  }
}
