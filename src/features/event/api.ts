import { DbError, unwrapAs } from '@/lib/db'
import type { EventRow } from '@/lib/schema'
import { supabase } from '@/lib/supabase'

/** Les mateixes columnes que l'Inici: les de detall no arriben fins a `reveal_at`. */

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
  /** Si ara dic que sí, hi entro. */
  readonly meToca: boolean
}

/** Funcions definer: un soci no pot llegir les files dels altres a la cua. */
export async function fetchWaitlist(eventId: string): Promise<WaitlistStatus> {
  const [position, size, turn] = await Promise.all([
    supabase.rpc('waitlist_position', { p_event_id: eventId }),
    supabase.rpc('waitlist_size', { p_event_id: eventId }),
    supabase.rpc('waitlist_my_turn', { p_event_id: eventId }),
  ])

  // Sense `?? null` ni `?? 0`: convertirien un error en «no hi ha ningú».
  if (position.error) throw new DbError(position.error)
  if (size.error) throw new DbError(size.error)
  if (turn.error) throw new DbError(turn.error)

  return {
    posicio: position.data ?? null,
    total: size.data ?? 0,
    meToca: turn.data ?? false,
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

/** Funcions definer: el nombre és públic i qui són no ho és. */
export async function fetchInterest(eventId: string): Promise<Interest> {
  const [mine, size] = await Promise.all([
    supabase.rpc('my_event_interest', { p_event_id: eventId }),
    supabase.rpc('event_interest_size', { p_event_id: eventId }),
  ])

  // Sense `?? false` ni `?? 0`: un error es pintaria com «no l'has premut».
  if (mine.error) throw new DbError(mine.error)
  if (size.error) throw new DbError(size.error)

  return { vol: mine.data ?? false, quants: size.data ?? 0 }
}

/** Una RPC que alterna i torna el recompte nou, per no fer dues peticions. */
export async function setInterest(eventId: string, vol: boolean): Promise<Interest> {
  const { data, error } = await supabase.rpc('set_event_interest', {
    p_event_id: eventId,
    p_vol: vol,
  })
  if (error) throw new DbError(error)
  return data as unknown as Interest
}
