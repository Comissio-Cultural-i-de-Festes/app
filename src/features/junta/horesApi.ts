import type { EventType } from '@/lib/model'
import { DbError, unwrapAs } from '@/lib/db'
import { rpc, supabase } from '@/lib/supabase'

/**
 * Les hores, des de la junta. El càlcul és a `private.minuts_persona`. Tres escriptures separades
 * perquè cadascuna deixa la seva línia al registre.
 */

/** Una persona dins de la pantalla d'hores d'una activitat. */
export interface HoresPersona {
  readonly user_id: string
  readonly nombre: string
  readonly avatar_url: string | null
  readonly checked_in_at: string | null
  readonly exit_photo_at: string | null
  /** Null quan només hi ha una de les dues marques i no se sap l'estona. */
  readonly minuts: number | null
  /** El que diria el càlcul sense l'excepció, per poder-ho ensenyar al costat. */
  readonly minuts_calcul: number | null
  readonly excepcio: boolean
}

/** El que torna `admin_hores_esdeveniment()`. */
export interface HoresEsdeveniment {
  readonly event_id: string
  readonly titol: string | null
  readonly tipo: EventType
  readonly starts_at: string
  readonly ends_at: string | null
  readonly minuts: number
  readonly a_la_uni: boolean
  /** Fals per a una casa rural, que no pot comptar mai. */
  readonly pot_ser_uni: boolean
  readonly visat_at: string | null
  readonly visat_per: string | null
  readonly persones: number
  readonly minuts_totals: number
  readonly gent: readonly HoresPersona[]
}

/** Una fila del resum del curs. */
export interface HoresSoci {
  readonly user_id: string
  readonly nombre: string
  readonly avatar_url: string | null
  readonly escola: string | null
  readonly curs: number | null
  readonly minuts: number
  readonly minuts_provisionals: number
  readonly quantes: number
}

/** Una activitat que espera que algú li miri les hores. */
export interface HoresPendentFila {
  readonly event_id: string
  readonly titol: string | null
  readonly starts_at: string
  readonly persones: number
  readonly minuts: number
}

/** Quanta feina queda abans de tancar la memòria, i quina és. */
export interface HoresPendents {
  readonly activitats: number
  readonly minuts: number
  /** De la més antiga a la més nova: la que fa més dies que espera, primer. */
  readonly files: readonly HoresPendentFila[]
}

export const horesKeys = {
  event: (eventId: string) => ['junta', 'hores', 'event', eventId] as const,
  socis: () => ['junta', 'hores', 'socis'] as const,
  pendents: () => ['junta', 'hores', 'pendents'] as const,
}

export async function fetchHoresEsdeveniment(eventId: string): Promise<HoresEsdeveniment> {
  const { data, error } = await supabase.rpc('admin_hores_esdeveniment', { p_event_id: eventId })
  if (error) throw new DbError(error)
  return data as unknown as HoresEsdeveniment
}

export async function fetchHoresSocis(): Promise<HoresSoci[]> {
  return unwrapAs<HoresSoci[]>(supabase.rpc('admin_hores_socis').select('*'))
}

export async function fetchHoresPendents(): Promise<HoresPendents> {
  const { data, error } = await supabase.rpc('admin_hores_pendents')
  if (error) throw new DbError(error)
  return data as unknown as HoresPendents
}

/** Les dues es desen juntes. La RPC treu el visat. */
export async function setEventHores(
  eventId: string,
  minuts: number,
  aLaUni: boolean,
): Promise<void> {
  const { error } = await supabase.rpc('admin_set_hores', {
    p_event_id: eventId,
    p_minuts: minuts,
    p_a_la_uni: aLaUni,
  })
  if (error) throw new DbError(error)
}

export async function visaHores(eventId: string, visat: boolean): Promise<void> {
  const { error } = await supabase.rpc('admin_visa_hores', {
    p_event_id: eventId,
    p_visat: visat,
  })
  if (error) throw new DbError(error)
}

/** Excepció d'una persona; `null` torna al càlcul. La RPC la refusa amb l'activitat visada. */
export async function setHoresPersona(
  eventId: string,
  userId: string,
  minuts: number | null,
): Promise<void> {
  // `rpc()` perquè el tipus generat de `p_minuts` no admet NULL.
  const { error } = await rpc<null>('admin_set_hores_persona', {
    p_event_id: eventId,
    p_user_id: userId,
    p_minuts: minuts,
  })
  if (error) throw new DbError(error)
}
