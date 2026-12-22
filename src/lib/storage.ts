import { queryOptions } from '@tanstack/react-query'

import { staleIn } from './prune'
import { SIGNED_TTL_SECONDS, signedKey } from './signedQuery'
import { SWEEP_BATCH, SWEEP_ROUNDS, byBucket } from './sweep'
import { supabase } from './supabase'

/** Buckets privats: es desa el camí i se signa en llegir, per una hora. */

export const COVERS = 'event-covers'
export const DOOR_PHOTOS = 'door-photos'
export const EVENT_PHOTOS = 'event-photos'
export const GIMCANA_PHOTOS = 'gimcana-photos'
export const AVATARS = 'avatars'

/** El costat més llarg, en píxels, de qualsevol cosa que es puja. */
const MAX_EDGE = 1600
const JPEG_QUALITY = 0.82

/** És la primera imatge que es baixa i no s'amplia. */
const COVER_EDGE = 1280
const COVER_QUALITY = 0.75

/**
 * Encongeix una foto abans que surti del telèfon.
 *
 * Una càmera de mòbil fa fotos de vuit a dotze megues: pujar-ne una per la wifi
 * d'una sala és un minut d'espera, passa del límit de cinc megues del cubell i en
 * una pantalla de 430 píxels no es nota la diferència.
 *
 * I SEMPRE PASSA PEL CANVAS, encara que no calgui encongir-la. Abans hi havia
 * un camí ràpid —si ja cabia i no calia escalar, es tornava el fitxer tal com
 * havia arribat— i aquell camí s'enduia les metadades EXIF amunt: un JPEG de
 * menys de dos megues fet amb el mòbil porta la marca del model i, si la
 * càmera té la ubicació encesa, **les coordenades d'on es va fer**. Els altres
 * tres cubells ja hi passaven sempre (`encodeJpeg` per a la galeria i la
 * gimcana, el canvas de la càmera per a la porta); els avatars i les portades
 * eren els dos que se saltaven la re-codificació, i són precisament els dos on
 * la foto surt del carret i no de la càmera de l'app.
 *
 * Re-codificar el que ja cabia costa unes dècimes de segon al telèfon i una
 * mica de qualitat. Val la pena: és l'única manera que «traiem les metadades»
 * sigui una frase certa i no «gairebé sempre».
 */
/** Un HEIC que el navegador no descodifica: es para abans de pujar. */
export class UnreadableImage extends Error {
  constructor(cause: unknown) {
    super('the browser cannot decode this file as an image', { cause })
    this.name = 'UnreadableImage'
  }
}

export async function shrinkImage(file: File): Promise<Blob> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch (cause) {
    throw new UnreadableImage(cause)
  }

  // L'original no es puja mai: porta l'EXIF, amb el lloc on es va fer la foto.
  try {
    const scale = Math.min(1, COVER_EDGE / Math.max(bitmap.width, bitmap.height))

    const canvas = document.createElement('canvas')
    // `Math.max(1, …)`, com a `encodeJpeg`: un retall panoràmic de 5000×1
    // arrodoneix el costat curt a zero, i un canvas de dimensió zero fa que
    // `toBlob` torni null.
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))

    const context = canvas.getContext('2d')
    if (context === null) throw new Error('no canvas')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, encodingFor(file.type), COVER_QUALITY)
    })
    if (blob === null) throw new Error('no blob')
    return blob
  } catch (cause) {
    throw new UnreadableImage(cause)
  }
}

/** WebP per a les imatges amb transparència, que en JPEG quedaria negra. */
function encodingFor(sourceType: string): string {
  return sourceType === 'image/png' || sourceType === 'image/webp' ? 'image/webp' : 'image/jpeg'
}

/**
 * Torna a codificar una imatge a JPEG, encongida si cal.
 *
 * Una portada pot sortir en WebP (`encodingFor`). D'aquí sempre en surt un JPEG,
 * que és el tipus amb què es desen les fotos.
 */
async function encodeJpeg(
  source: Blob,
  maxEdge: number,
  quality: number,
  square = false,
): Promise<Blob> {
  // Un HEIC del carret fora de Safari: que arribi com a `UnreadableImage` i no
  // com un error anònim que la pantalla confondria amb una xarxa caiguda.
  let bitmap: ImageBitmap
  try {
    // Explícit: amb un retall quadrat, una orientació EXIF mal llegida talla
    // el costat que no toca.
    bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' })
  } catch (cause) {
    throw new UnreadableImage(cause)
  }
  // Retall central quadrat si es demana: el costat curt mana i es perd el
  // sobrant de l'altre, repartit a banda i banda.
  const side = square ? Math.min(bitmap.width, bitmap.height) : null
  const cropW = side ?? bitmap.width
  const cropH = side ?? bitmap.height
  const cropX = Math.floor((bitmap.width - cropW) / 2)
  const cropY = Math.floor((bitmap.height - cropH) / 2)
  const scale = Math.min(1, maxEdge / Math.max(cropW, cropH))

  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(cropW * scale))
  canvas.height = Math.max(1, Math.round(cropH * scale))

  const context = canvas.getContext('2d')
  if (context === null) throw new Error('no canvas')
  context.drawImage(bitmap, cropX, cropY, cropW, cropH, 0, 0, canvas.width, canvas.height)
  bitmap.close()

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', quality)
  })
  if (blob === null) throw new Error('no jpeg')
  return blob
}

/** La foto de galeria, a mida de mirar-la i no a mida de càmera. */
export function galleryImage(file: Blob): Promise<Blob> {
  return encodeJpeg(file, MAX_EDGE, JPEG_QUALITY)
}

/** 384 px: tres vegades la mida més gran a què es pinta. */
const AVATAR_EDGE = 384
const AVATAR_QUALITY = 0.8

export function avatarImage(file: Blob): Promise<Blob> {
  return encodeJpeg(file, AVATAR_EDGE, AVATAR_QUALITY, true)
}

/** Miniatura al telèfon perquè la graella no baixi les fotos senceres. */
const THUMB_EDGE = 400
const THUMB_QUALITY = 0.7

export function thumbnail(file: Blob): Promise<Blob> {
  return encodeJpeg(file, THUMB_EDGE, THUMB_QUALITY)
}

const EXTENSIONS: Readonly<Record<string, string>> = {
  'image/png': 'png',
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
}

/** Puja una portada i retorna el camí de l'objecte per guardar a l'esdeveniment. */
export async function uploadCover(file: File, eventId: string): Promise<string> {
  const body = await shrinkImage(file)

  // El nom segueix el que ha tornat, no el que s'esperava. Com que shrinkImage
  // sempre torna a codificar, això és un JPEG en tots els camins que van
  // funcionar, però encara retorna l'original si el canvas mateix ha fallat, i
  // dir-li .jpg desaria un PNG amb un nom que menteix.
  const type = body.type === '' ? 'image/jpeg' : body.type
  const extension = EXTENSIONS[type] ?? 'jpg'

  // L'id al camí, i una marca de temps perquè canviar una portada mai no hagi de
  // lluitar amb una còpia en memòria cau de l'anterior amb el mateix nom.
  const path = `${eventId}/${String(Date.now())}.${extension}`

  const { error } = await supabase.storage
    .from(COVERS)
    .upload(path, body, { contentType: type, upsert: false })

  if (error) throw error
  return path
}

/**
 * `{uid}/{quan}`: la carpeta és el permís (migració 42) i un nom nou evita la cau. El
 * bucket no admet PNG.
 */
export async function uploadAvatar(body: Blob, userId: string): Promise<string> {
  const type = body.type === 'image/webp' ? 'image/webp' : 'image/jpeg'
  const extension = type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${userId}/${String(Date.now())}.${extension}`

  const { error } = await supabase.storage
    .from(AVATARS)
    .upload(path, body, { contentType: type, upsert: false })

  if (error) throw error
  return path
}

/** Quina meitat del díptic, que també és quin permís. */
export type DoorPhotoKind = 'entrada' | 'sortida'

/** El camí és el permís (migració 34). Sense PNG al bucket. */
export async function uploadDoorPhoto(
  body: Blob,
  kind: DoorPhotoKind,
  eventId: string,
  userId: string,
): Promise<string> {
  const type = body.type === 'image/webp' ? 'image/webp' : 'image/jpeg'
  const extension = type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${kind}/${eventId}/${userId}/${String(Date.now())}.${extension}`

  const { error } = await supabase.storage
    .from(DOOR_PHOTOS)
    .upload(path, body, { contentType: type, upsert: false })

  if (error) throw error
  return path
}

/** S'anuncia l'esborrat perquè `QueryProvider` en tregui les URL signades. */
export const STORAGE_REMOVED = 'storage-removed'
export const storageRemovals = new EventTarget()

export interface Removed {
  readonly bucket: string
  readonly paths: readonly string[]
}

/** Torna els camins que l'storage diu que ha tret, i llança si no ha pogut. */
export async function removeObjects(bucket: string, paths: readonly string[]): Promise<string[]> {
  if (paths.length === 0) return []
  const { data, error } = await supabase.storage.from(bucket).remove([...paths])
  if (error) throw error
  const removed = data.map((row) => row.name)
  storageRemovals.dispatchEvent(
    new CustomEvent<Removed>(STORAGE_REMOVED, { detail: { bucket, paths: removed } }),
  )
  return removed
}

/**
 * Es crida després que la fila apunti al nou. No llança: el que quedi ho treu
 * l'escombrada (migració 91).
 */
export async function keepOnly(bucket: string, folder: string, keep: string | null): Promise<void> {
  try {
    const { data, error } = await supabase.storage.from(bucket).list(folder, { limit: 1000 })
    if (error) return
    await removeObjects(bucket, staleIn(folder, data, keep))
  } catch {
    // Vegeu a dalt: l'escombrada diària ho recull.
  }
}

/**
 * La base decideix què sobra. De mil en mil, fins a `SWEEP_ROUNDS`, i para si una volta
 * no treu res.
 */
export async function sweepStorage(): Promise<number | null> {
  let removed = 0
  try {
    for (let round = 0; round < SWEEP_ROUNDS; round++) {
      const { data, error } = await supabase.rpc('my_storage_garbage', { p_limit: SWEEP_BATCH })
      if (error) return round === 0 ? null : removed
      let thisRound = 0
      for (const [bucket, paths] of byBucket(data)) {
        thisRound += (await removeObjects(bucket, paths).catch(() => [])).length
      }
      removed += thisRound
      if (data.length < SWEEP_BATCH || thisRound === 0) break
    }
    return removed
  } catch {
    return removed > 0 ? removed : null
  }
}

/**
 * Una clau per camí i una petició per bucket i microtasca. Els reintents es fan al lot
 * (`retry: false`) per no multiplicar peticions; una fila sense URL es desa com a
 * `null`.
 */

const batches = new Map<
  string,
  { readonly paths: Set<string>; readonly ready: Promise<Map<string, string>> }
>()

/** Esperes abans de cada reintent: les que React Query fa servir per defecte. */
const RETRY_DELAYS_MS = [1000, 2000]

/** Un 4xx és una resposta, no un tall; el 408 i el 429 sí que passen sols. */
function worthRetrying(error: unknown): boolean {
  const status: unknown =
    typeof error === 'object' && error !== null && 'status' in error ? error.status : undefined
  if (typeof status !== 'number') return true
  return status < 400 || status >= 500 || status === 408 || status === 429
}

async function signWithRetries(bucket: string, paths: readonly string[]) {
  for (let attempt = 0; ; attempt++) {
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrls([...paths], SIGNED_TTL_SECONDS)
    if (!error) return data
    const delay = RETRY_DELAYS_MS[attempt]
    if (delay === undefined || !worthRetrying(error)) throw error
    await new Promise((resolve) => setTimeout(resolve, delay))
  }
}

async function signBatch(bucket: string, paths: readonly string[]): Promise<Map<string, string>> {
  const data = await signWithRetries(bucket, paths)

  const out = new Map<string, string>()
  for (const row of data) {
    // Tots dos camps són anul·lables al tipus de resposta: una crida per lots
    // informa d'un error per objecte retornant nuls per a aquella fila, en lloc
    // de fallar tota la petició.
    const path: unknown = row.path
    const url: unknown = row.signedUrl
    if (typeof path === 'string' && path !== '' && typeof url === 'string' && url !== '') {
      out.set(path, url)
    }
  }
  return out
}

function enqueue(bucket: string, path: string): Promise<string | null> {
  let batch = batches.get(bucket)
  if (batch === undefined) {
    const paths = new Set<string>()
    const ready = Promise.resolve().then(() => {
      batches.delete(bucket)
      return signBatch(bucket, [...paths])
    })
    batch = { paths, ready }
    batches.set(bucket, batch)
  }
  batch.paths.add(path)
  return batch.ready.then((urls) => urls.get(path) ?? null)
}

/** La consulta d'un objecte: la seva clau marcada i la seva URL, o `null`. */
export function signedUrlQuery(bucket: string, path: string) {
  return queryOptions({
    queryKey: signedKey(bucket, path),
    queryFn: () => enqueue(bucket, path),
  })
}
