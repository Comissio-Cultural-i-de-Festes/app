import { DbError, unwrapAs } from '@/lib/db'
import { supabase } from '@/lib/supabase'

/**
 * Com arribar-hi, quan no hi ha tren.
 *
 * `places` és el nombre de seients que s'ofereixen a altres persones: el
 * conductor no n'és un. El dibuix mostra `places + 1` al cotxe, perquè és la
 * capacitat real del cotxe; el número del formulari és el que algú està cedint.
 *
 * Els seients es llegeixen directament de `ride_seats`, la política de la qual
 * els publica a qualsevol soci un cop revelat l'esdeveniment: qui va amb qui és
 * tot el sentit. Agafar-ne un passa per `join_ride`, que és l'única entrada:
 * la comprovació de places s'ha de fer dins del mateix bloqueig que l'escriptura.
 */

export type Sentit = 'anada' | 'tornada' | 'anada_tornada'

export interface Seat {
  readonly user_id: string
  readonly created_at: string
  /** `convidat` es reserva per a algú que encara no ha dit que sí. */
  readonly estat: 'convidat' | 'a_dins'
  readonly profiles: { readonly nombre: string; readonly avatar_url: string | null } | null
}

export interface Ride {
  readonly id: string
  readonly event_id: string
  readonly driver_id: string
  readonly sentit: Sentit
  readonly origen: string
  readonly hora_sortida: string | null
  readonly places: number
  readonly notes: string | null
  readonly created_at: string
  readonly driver: { readonly nombre: string; readonly avatar_url: string | null } | null
  readonly seats: readonly Seat[]
}

export const rideKeys = {
  list: (eventId: string) => ['rides', eventId] as const,
  phones: (rideId: string) => ['rides', 'phones', rideId] as const,
  candidates: (rideId: string) => ['rides', 'candidates', rideId] as const,
}

const COLUMNS =
  'id, event_id, driver_id, sentit, origen, hora_sortida, places, notes, created_at, ' +
  'driver:profiles!rides_driver_id_fkey(nombre, avatar_url), ' +
  // Dos nivells de profunditat, amb la clau forana anomenada. Verificat amb
  // PostgREST i no assumit: l'alternativa era una segona consulta per cotxe.
  'seats:ride_seats(user_id, created_at, estat, profiles!ride_seats_user_id_fkey(nombre, avatar_url))'

export async function fetchRides(eventId: string): Promise<Ride[]> {
  return unwrapAs<Ride[]>(
    supabase
      .from('rides')
      .select(COLUMNS)
      .eq('event_id', eventId)
      .order('hora_sortida', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true }),
  )
}

/**
 * Què va respondre agafar un seient. Cap d'aquestes no és una fallada de
 * la petició.
 */
export type JoinResult =
  'a_dins' | 'sense_places' | 'ets_el_conductor' | 'ja_hi_ets' | 'altre_cotxe' | 'no_hi_es'

export async function joinRide(rideId: string): Promise<JoinResult> {
  const { data, error } = await supabase.rpc('join_ride', { p_ride_id: rideId })
  if (error) throw new DbError(error)
  return (data as unknown as { estat: JoinResult }).estat
}

export async function leaveRide(rideId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('ride_seats')
    .delete()
    .eq('ride_id', rideId)
    .eq('user_id', userId)
  if (error) throw new DbError(error)
}

export async function offerRide(ride: {
  readonly eventId: string
  readonly driverId: string
  readonly sentit: Sentit
  readonly origen: string
  readonly places: number
  readonly horaSortida: string | null
  readonly notes: string | null
}): Promise<void> {
  const { error } = await supabase.from('rides').insert({
    event_id: ride.eventId,
    driver_id: ride.driverId,
    sentit: ride.sentit,
    origen: ride.origen.trim(),
    places: ride.places,
    hora_sortida: ride.horaSortida,
    notes: ride.notes,
  })
  if (error) throw new DbError(error)
}

/**
 * Recuperar el cotxe. Els passatgers perden els seus seients, i això es diu en
 * veu alta.
 */
export async function withdrawRide(rideId: string): Promise<void> {
  const { error } = await supabase.from('rides').delete().eq('id', rideId)
  if (error) throw new DbError(error)
}

export interface Phone {
  readonly user_id: string
  readonly nombre: string
  readonly telefon: string | null
}

/**
 * Els números dels passatgers, i només per al seu conductor.
 *
 * Torna buit per a qualsevol altre (ho decideix la funció, no aquesta crida),
 * així que una llista buida aquí vol dir «no és teu per veure» o «ningú no
 * s'ha unit». La pantalla només demana un cotxe que ja sap que és de qui ho
 * crida.
 */
export async function fetchPhones(rideId: string): Promise<Phone[]> {
  return unwrapAs<Phone[]>(supabase.rpc('ride_phones', { p_ride_id: rideId }).select('*'))
}

/**
 * Per a qui un conductor podria reservar un seient: actiu, no ell mateix, i
 * encara no hi va.
 */
export interface Candidate {
  readonly user_id: string
  readonly nombre: string
  readonly avatar_url: string | null
}

export async function fetchCandidates(rideId: string): Promise<Candidate[]> {
  return unwrapAs<Candidate[]>(supabase.rpc('ride_candidates', { p_ride_id: rideId }).select('*'))
}

/** Què va respondre reservar un seient. El mateix vocabulari que agafar-ne un. */
export type InviteResult = JoinResult | 'convidat'

export async function inviteToRide(rideId: string, userId: string): Promise<InviteResult> {
  const { data, error } = await supabase.rpc('invite_to_ride', {
    p_ride_id: rideId,
    p_user_id: userId,
  })
  if (error) throw new DbError(error)
  return (data as unknown as { estat: InviteResult }).estat
}
