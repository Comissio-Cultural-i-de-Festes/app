import { DbError, unwrapAs } from '@/lib/db'
import { DOOR_PHOTOS, keepOnly, removeObjects, uploadDoorPhoto } from '@/lib/storage'
import { supabase } from '@/lib/supabase'

/**
 * Les nits en què vas ser, i les dues fotografies de cadascuna.
 *
 * Una RPC i un lot d'URLs signades, perquè la pantalla del díptic mostra una
 * nit i una llista de les nits anteriors, i fer-ho amb una petició per nit
 * seria una petició per nit.
 *
 * `my_photos()` retorna cada nit a què vas quedar fitxat, tingui fotografies o
 * no. Sembla massa fins que llegeixes els dibuixos: hi ha un cas per a «no en
 * tens cap», quan la junta tenia la càmera de la porta apagada i tu no vas fer
 * la teva, i la pantalla per a això ha de ser accessible a qui hi va ser.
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
 * La teva fotografia al final d'una nit.
 *
 * Primer es puja i després s'apunta la fila cap a ella: el mateix ordre que a la
 * porta, i per la mateixa raó, que el camí no existeix fins que existeix
 * l'objecte. Si la RPC refusa, l'objecte s'esborra de seguida; una fotografia
 * de la cara d'algú no es deixa per allà perquè una escriptura ha fallat.
 *
 * I quan la fila ja apunta a la nova, la que reemplaça també se'n va. Fins ara
 * un selfie refet deixava l'antic al bucket per sempre: una fotografia de la
 * cara d'algú que ja no apuntava a res. No s'espera i mai no llança errors: la
 * imatge ja s'ha desat en aquest punt, i tot el que sobrevisqui a una connexió
 * caiguda ho recull la neteja diària (migració 91).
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

/**
 * La d'arribada, que des de la migració 36 també te la fas tu.
 *
 * Mateixa forma que la de sortida i pel mateix motiu: el camí no existeix fins
 * que l'objecte hi és, o sigui que primer puja i després la fila hi apunta. Si
 * la RPC diu que no, l'objecte se'n va tot seguit — una foto solta de la cara
 * d'algú no es deixa per allà perquè una escriptura ha fallat. I la que
 * substitueix se'n va un cop la fila apunta a la nova, com a la de sortida.
 */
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
