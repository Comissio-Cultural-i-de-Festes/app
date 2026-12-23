import { DbError, unwrapAs } from '@/lib/db'
import type { Abast, EventType } from '@/lib/model'
import type { EventRow } from '@/lib/schema'
import { COVERS, keepOnly } from '@/lib/storage'
import { supabase } from '@/lib/supabase'

import { fetchCheckins } from './checkinsApi'
import { fetchAttendees, fetchQueue, fetchRequests } from './paymentsApi'

/** Per `admin_save_event`, que escriu `events` i `event_details` en una transacció. */

export interface EventDraft {
  readonly id: string | null
  readonly titulo: string
  readonly tipo: EventType
  readonly starts_at: string
  readonly ends_at: string | null
  readonly plazas: number | null
  readonly precio_cents: number
  readonly puntos: number | null
  readonly teaser: string | null
  readonly reveal_at: string | null
  readonly published: boolean
  /** Un sí en aquest és una petició que la junta ha de decidir. */
  readonly cal_confirmacio: boolean
  /** Si l'esdeveniment mostra el bloc de cotxes compartits. */
  readonly te_cotxes: boolean
  /**
   * Qui hi ha de venir. Només vol dir res amb `tipo = 'reunio'`, i
   * `admin_save_event` refusa una festa d'àmbit `junta`.
   */
  readonly abast: Abast
  readonly descripcion: string | null
  readonly ubicacion: string | null
  readonly cover_url: string | null
  readonly transport_info: string | null
}

export const eventFormKeys = {
  templates: (meetings: boolean) => ['junta', 'templates', meetings] as const,
  memberCount: () => ['junta', 'memberCount'] as const,
  signedUp: (eventId: string) => ['junta', 'signedUp', eventId] as const,
  checkedIn: (eventId: string) => ['junta', 'checkedIn', eventId] as const,
  pointValues: () => ['junta', 'pointValues'] as const,
  geo: (eventId: string) => ['junta', 'geo', eventId] as const,
}

/**
 * On és un esdeveniment.
 *
 * Va per RPC i no per `select` perquè la taula viu al schema `private` i no té
 * cap grant: és l'única escletxa per on surten les coordenades, i està tancada
 * amb la mateixa clau que la resta del panell. Un soci que cridi això rep zero
 * files, no un error.
 */
export interface Geo {
  readonly lat: number
  readonly lng: number
  readonly radi_m: number
}

export async function fetchGeo(eventId: string): Promise<Geo | null> {
  const rows = await unwrapAs<Geo[]>(
    supabase.rpc('admin_event_geo', { p_event_id: eventId }).select('*'),
  )
  return rows[0] ?? null
}

/** Null l'esborra, que és com es treu el fitxatge per ubicació d'un esdeveniment. */
export async function saveGeo(eventId: string, geo: Geo | null): Promise<void> {
  const { error } = await supabase.rpc('admin_save_geo', {
    p_event_id: eventId,
    ...(geo === null ? {} : { p_lat: geo.lat, p_lng: geo.lng, p_radi_m: geo.radi_m }),
  })
  if (error) throw new DbError(error)
}

/**
 * `requestId` és el mateix en tots els intents d'un de nou: si la resposta es perd,
 * tornar-hi troba el que ja s'ha creat.
 */
export async function saveEvent(draft: EventDraft, requestId: string): Promise<string> {
  const args = {
    p_titulo: draft.titulo,
    p_tipo: draft.tipo,
    p_starts_at: draft.starts_at,
    ...(draft.plazas === null ? {} : { p_plazas: draft.plazas }),
    p_precio_cents: draft.precio_cents,
    ...(draft.puntos === null ? {} : { p_puntos: draft.puntos }),
    ...(draft.teaser === null ? {} : { p_teaser: draft.teaser }),
    ...(draft.reveal_at === null ? {} : { p_reveal_at: draft.reveal_at }),
    p_published: draft.published,
    p_cal_confirmacio: draft.cal_confirmacio,
    p_te_cotxes: draft.te_cotxes,
    ...(draft.descripcion === null ? {} : { p_descripcion: draft.descripcion }),
    ...(draft.ubicacion === null ? {} : { p_ubicacion: draft.ubicacion }),
    ...(draft.ends_at === null ? {} : { p_ends_at: draft.ends_at }),
    ...(draft.cover_url === null ? {} : { p_cover_url: draft.cover_url }),
    ...(draft.transport_info === null ? {} : { p_transport_info: draft.transport_info }),
    p_abast: draft.abast,
  }
  const { data, error } =
    draft.id === null
      ? await supabase.rpc('admin_create_event', { ...args, p_client_request_id: requestId })
      : await supabase.rpc('admin_save_event', { ...args, p_id: draft.id })

  if (error) throw new DbError(error)
  return data
}

/** Els tres últims que ja han passat: reunions si es convoca una reunió, i si no la resta. */
export async function fetchTemplates(meetings: boolean): Promise<EventRow[]> {
  const past = supabase
    .from('events_public')
    .select(
      'id, titulo, tipo, starts_at, teaser, reveal_at, revelat, plazas, precio_cents, ' +
        'puntos, published, cal_confirmacio, te_cotxes, descripcion, ubicacion, ends_at, ' +
        'cover_url, transport_info, abast, tancada_at, acta',
    )
    .lt('starts_at', new Date().toISOString())
  return unwrapAs<EventRow[]>(
    (meetings ? past.eq('tipo', 'reunio') : past.neq('tipo', 'reunio'))
      .order('starts_at', { ascending: false })
      .limit(3),
  )
}

/**
 * Per RPC: l'UPDATE directe sobre `events` està revocat i el canvi queda a `audit_log`.
 */
export async function setPublished(eventId: string, published: boolean): Promise<void> {
  const { error } = await supabase.rpc('admin_set_published', {
    p_event_id: eventId,
    p_published: published,
  })
  if (error) throw new DbError(error)
}

/**
 * Elimina un esdeveniment que mai no va passar.
 *
 * La base de dades el refusa quan l'esdeveniment té punts: la clau forana de
 * `points_log` és ON DELETE SET NULL, així que eliminar-ne un mantindria els
 * punts de tothom i perdria el que servien. Aquest cas torna com a P0001 i la
 * pantalla diu que cal despublicar.
 */
export async function deleteEvent(eventId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_delete_event', { p_event_id: eventId })
  if (error) throw new DbError(error)
  // L'storage no deixa esborrar des de SQL; si falla, ho neteja l'escombrada diària
  // (migració 91).
  void keepOnly(COVERS, eventId, null)
}

/**
 * Deixa a la carpeta de l'esdeveniment només la portada que fa servir.
 *
 * Es crida quan l'esdeveniment ja s'ha desat apuntant a `keep`, mai abans: si
 * l'esborrat anés primer i el desat fallés, la portada de l'esdeveniment seria
 * un objecte que ja no existeix.
 */
export function dropOldCovers(eventId: string, keep: string): void {
  void keepOnly(COVERS, eventId, keep)
}

/**
 * Quanta gent ho veuria. El número és el que fa que la frase s'entengui:
 * «no ho veu ningú» i «ho veuen 214 persones» són decisions diferents.
 */
export async function fetchMemberCount(): Promise<number> {
  const { count, error } = await supabase
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .eq('estat', 'actiu')
  if (error) throw new DbError(error)
  return count ?? 0
}

/** Qui ha de saber que el pla canvia: els que hi van, els que esperen i els pendents. */
export async function fetchSignedUp(eventId: string): Promise<number> {
  const llistes = await Promise.all([
    fetchAttendees(eventId),
    fetchQueue(eventId),
    fetchRequests(eventId),
  ])
  return llistes.reduce((total, llista) => total + llista.length, 0)
}

export async function fetchCheckedIn(eventId: string): Promise<number> {
  return (await fetchCheckins(eventId)).length
}

export interface PointValue {
  readonly mena: string
  readonly clau: string
  readonly punts: number
  readonly ordre: number
}

export async function fetchPointValues(): Promise<PointValue[]> {
  return unwrapAs<PointValue[]>(
    supabase.from('point_values').select('mena, clau, punts, ordre').order('ordre'),
  )
}

/**
 * El final que toca quan es mou l'inici: la mateixa durada, o la d'una nit (hora i
 * mitja si és una reunió). Es compta en hora de rellotge.
 */
export function movedEnd(starts: string, ends: string, next: string, meeting: boolean): string {
  if (!LOCAL_INPUT.test(next)) return ends
  const clock = (value: string) => Date.parse(`${value}:00Z`)
  const lasts = starts === '' || ends === '' ? Number.NaN : clock(ends) - clock(starts)
  if (!(lasts > 0) && starts === '' && ends > next) return ends
  const ms = clock(next) + (lasts > 0 ? lasts : (meeting ? 90 : 240) * 60_000)
  return new Date(ms).toISOString().slice(0, 16)
}

/**
 * Una marca de temps que l'input `datetime-local` pot contenir, a la zona de
 * l'associació.
 *
 * L'input no té cap concepte de zona horària: mostra i retorna text d'hora de
 * rellotge. Donar-li una cadena UTC mostraria a un comitè de Mataró una hora
 * d'inici dues hores desplaçada tot l'estiu, i la «corregirien».
 */
export function toLocalInput(iso: string | null, timeZone: string): string {
  if (iso === null) return ''
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso))
  // sv-SE dona "2026-09-19 21:00" i el camp vol una T
  return parts.replace(' ', 'T')
}

/**
 * I la tornada.
 *
 * Calcula el desfase de la zona en aquell moment formatant una suposició i
 * mesurant quant s'ha equivocat, cosa que gestiona tant l'horari d'estiu com
 * les dues nits a l'any en què es mouen els rellotges, sense cap taula de regles.
 */
const LOCAL_INPUT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/

export function fromLocalInput(value: string, timeZone: string): string | null {
  // La forma es comprova abans d'analitzar, no després. El parser de dates de
  // V8 és tan permissiu que treu un any de gairebé qualsevol cadena («not a
  // date:00Z» torna el primer de gener del 2000, no Invalid Date), així que una
  // comprovació només de NaN deixa passar les tonteries com a marca de temps.
  if (!LOCAL_INPUT.test(value)) return null

  const guess = new Date(`${value}:00Z`)
  if (Number.isNaN(guess.getTime())) return null

  const shown = toLocalInput(guess.toISOString(), timeZone)
  const drift = new Date(`${shown}:00Z`).getTime() - guess.getTime()
  return new Date(guess.getTime() - drift).toISOString()
}
