import { DbError } from '@/lib/db'
import { EVENT_PHOTOS, galleryImage, removeObjects, thumbnail } from '@/lib/storage'
import { supabase } from '@/lib/supabase'

/**
 * La foto i la miniatura van a la mateixa fila i carpeta. Primer es pugen els objectes i després la
 * fila; si la fila falla, es treuen.
 */

export interface GalleryPhoto {
  readonly id: string
  readonly path: string
  readonly thumb_path: string
  readonly created_at: string
  readonly user_id: string
  readonly nom: string
  readonly meva: boolean
  readonly denunciada: boolean
}

export interface PhotoCount {
  readonly quantes: number
  readonly persones: number
}

export type ReportReason = 'hi_surto' | 'no_es_d_aquella_nit' | 'altra'

export const galleryKeys = {
  all: () => ['gallery'] as const,
  photos: (eventId: string) => ['gallery', 'photos', eventId] as const,
  count: (eventId: string) => ['gallery', 'count', eventId] as const,
  reports: () => ['junta', 'photoReports'] as const,
}

export async function fetchPhotos(eventId: string): Promise<GalleryPhoto[]> {
  const { data, error } = await supabase.rpc('event_photos', { p_event_id: eventId })
  if (error) throw new DbError(error)
  return data ?? []
}

export async function fetchPhotoCount(eventId: string): Promise<PhotoCount> {
  const { data, error } = await supabase.rpc('event_photo_count', { p_event_id: eventId })
  if (error) throw new DbError(error)
  return data?.[0] ?? { quantes: 0, persones: 0 }
}

/** Qui ho crida les puja d'una en una, que la wifi d'una sala plena no n'aguanta més. */
export async function uploadPhoto(file: File, eventId: string, userId: string): Promise<void> {
  const stamp = `${String(Date.now())}${String(Math.floor(Math.random() * 1000))}`
  const base = `${eventId}/${userId}/${stamp}`
  const path = `${base}.jpg`
  const thumbPath = `${base}.thumb.jpg`

  // Sempre re-codificades: el bucket només accepta JPEG i WebP.
  const big = await galleryImage(file)
  const small = await thumbnail(big)

  const bucket = supabase.storage.from(EVENT_PHOTOS)

  const up = await bucket.upload(path, big, { contentType: 'image/jpeg', upsert: false })
  if (up.error) throw up.error

  const upThumb = await bucket.upload(thumbPath, small, {
    contentType: 'image/jpeg',
    upsert: false,
  })
  if (upThumb.error) {
    await bucket.remove([path])
    throw upThumb.error
  }

  const { error } = await supabase
    .from('event_photos')
    .insert({ event_id: eventId, user_id: userId, path, thumb_path: thumbPath })

  if (error) {
    await bucket.remove([path, thumbPath])
    throw new DbError(error)
  }
}

/** Primer la fila i després els objectes, perquè la graella no quedi amb un forat. */
export async function deletePhoto(photo: GalleryPhoto): Promise<void> {
  const { error } = await supabase.from('event_photos').delete().eq('id', photo.id)
  if (error) throw new DbError(error)
  // `removeObjects` treu també la URL signada. El que quedi ho recull l'escombrada diària (migració
  // 91).
  await removeObjects(EVENT_PHOTOS, [photo.path, photo.thumb_path]).catch(() => [])
}

export async function reportPhoto(photoId: string, motiu: ReportReason): Promise<string> {
  const { data, error } = await supabase.rpc('report_photo', {
    p_photo_id: photoId,
    p_motiu: motiu,
  })
  if (error) throw new DbError(error)
  return (data as { estat?: string } | null)?.estat ?? 'rebuda'
}

// ── la junta ────────────────────────────────────────────────────────────────

export interface ReportedPhoto {
  readonly photo_id: string
  readonly thumb_path: string
  readonly path: string
  readonly event_id: string
  readonly titol: string
  readonly pujada_per: string
  readonly motiu: ReportReason
  readonly quantes: number
  readonly despenjada: boolean
}

export async function fetchReported(): Promise<ReportedPhoto[]> {
  const { data, error } = await supabase.rpc('admin_reported_photos')
  if (error) throw new DbError(error)
  return (data ?? []) as ReportedPhoto[]
}

export async function decidePhoto(photoId: string, despenja: boolean): Promise<void> {
  const { error } = await supabase.rpc('admin_decide_photo', {
    p_photo_id: photoId,
    p_despenja: despenja,
  })
  if (error) throw new DbError(error)
}
