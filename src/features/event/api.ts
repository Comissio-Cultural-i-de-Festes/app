import { DbError, unwrapAs } from '@/lib/db'
import type { EventRow } from '@/lib/schema'
import { supabase } from '@/lib/supabase'

/**
 * Un esdeveniment, complet.
 *
 * Les mateixes columnes que la llista de la pantalla d'inici, perquè és la
 * mateixa vista i les mateixes regles de revelació: les columnes de detall no
 * hi són, en lloc d'estar en blanc, fins a reveal_at, i `revelat` és el que
 * diu quina de les dues coses passa.
 */

const EVENT_COLUMNS =
  'id, titulo, tipo, starts_at, teaser, reveal_at, revelat, plazas, ' +
  'precio_cents, puntos, published, cal_confirmacio, te_cotxes, descripcion, ubicacion, ' +
  'ends_at, cover_url, transport_info, abast, tancada_at, acta'

export const eventKeys = {
  revealed: () => ['event', 'revealed'] as const,
  one: (id: string) => ['event', id] as const,
  waitlist: (id: string) => ['event', id, 'waitlist'] as const,
  interest: (id: string) => ['event', id, 'interest'] as const,
}

export async function fetchEvent(id: string): Promise<EventRow | null> {
  const rows = await unwrapAs<EventRow[]>(
    supabase.from('events_public').select(EVENT_COLUMNS).eq('id', id).limit(1),
  )
  return rows[0] ?? null
}

export interface WaitlistStatus {
  readonly posicio: number | null
  readonly total: number
}

/**
 * On ets a la cua, i quant és de llarga.
 *
 * Dues funcions definer en lloc d'una lectura de la taula: saber que ets el
 * quart implica comptar tres files d'altres persones, i un soci no les pot
 * llegir. Tornen com a números i res més: ni noms, ni cap pista de qui és
 * davant.
 */
export async function fetchWaitlist(eventId: string): Promise<WaitlistStatus> {
  const [position, size] = await Promise.all([
    supabase.rpc('waitlist_position', { p_event_id: eventId }),
    supabase.rpc('waitlist_size', { p_event_id: eventId }),
  ])

  // `?? null` i `?? 0` haurien convertit els dos errors en fets: sense posició
  // vol dir «ets a la llista en algun lloc», i una mida zero vol dir «ningú no
  // espera». Cap de les dues coses no la sabem.
  if (position.error) throw new DbError(position.error)
  if (size.error) throw new DbError(size.error)

  return {
    posicio: position.data ?? null,
    total: size.data ?? 0,
  }
}

/** Cèntims a alguna cosa que una persona llegeix. Gratuït és gratuït, no «0,00 €». */
export function formatPrice(cents: number, locale: string): string | null {
  if (cents <= 0) return null
  return formatMoney(cents, locale)
}

/**
 * El mateix, per a un import que és un total i no un preu.
 *
 * El zero és una resposta real aquí (encara ningú no ha pagat), mentre que en
 * un esdeveniment vol dir que és gratuït. Per això són dues funcions separades.
 */
export function formatMoney(cents: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100)
}

export interface Interest {
  /** Si aquesta persona ja ha premut «Avisa'm». */
  readonly vol: boolean
  readonly quants: number
}

/**
 * Qui està pendent de la revelació, en dues xifres i cap nom.
 *
 * Dues funcions definer i no una lectura de `event_interest`: el nombre és
 * públic —és el que fa que la pantalla del teaser funcioni— i qui són no ho és.
 * `authenticated` no té SELECT sobre la taula, i per tant «no hi ha ningú» i
 * «no ho puc saber» no es poden confondre: si la petició falla, falla.
 */
export async function fetchInterest(eventId: string): Promise<Interest> {
  const [mine, size] = await Promise.all([
    supabase.rpc('my_event_interest', { p_event_id: eventId }),
    supabase.rpc('event_interest_size', { p_event_id: eventId }),
  ])

  // Ni `?? false` ni `?? 0`: convertirien una petició fallida en un fet —«no
  // l'has premut» i «no hi ha ningú esperant»— i el botó es dibuixaria com si
  // no s'hagués premut mai.
  if (mine.error) throw new DbError(mine.error)
  if (size.error) throw new DbError(size.error)

  return { vol: mine.data ?? false, quants: size.data ?? 0 }
}

/**
 * Prem o desprem el botó.
 *
 * Una RPC i no un insert/delete segons l'estat: el client no ha de saber en
 * quin dels dos està per decidir quina operació fa, i la resposta ja porta el
 * recompte nou —demanar-lo després seria una segona petició que pot arribar
 * abans.
 */
export async function setInterest(eventId: string, vol: boolean): Promise<Interest> {
  const { data, error } = await supabase.rpc('set_event_interest', {
    p_event_id: eventId,
    p_vol: vol,
  })
  if (error) throw new DbError(error)
  return data as unknown as Interest
}
