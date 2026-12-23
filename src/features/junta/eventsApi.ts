import { unwrapAs } from '@/lib/db'
import type { EventRow } from '@/lib/schema'
import { supabase } from '@/lib/supabase'

import { HOUR_MS, JUNTA_BACK_MS } from './finestra'

/**
 * Esdeveniments de la junta, amb esborranys i sense reunions. Hi són fins a vuit hores després de
 * començar, o fins que s'acaben si és més tard, com a `junta_home()` (migració 89).
 */

const COLUMNS =
  'id, titulo, tipo, starts_at, ends_at, published, reveal_at, revelat, precio_cents, plazas'

/** Arrodonit a l'hora, com el de casa: una clau de cau estable i no una de nova a cada render. */
export function juntaHorizonIso(now: number = Date.now()): string {
  return new Date(Math.floor((now - JUNTA_BACK_MS) / HOUR_MS) * HOUR_MS).toISOString()
}

export const juntaEventKeys = {
  list: (horizon: string) => ['junta', 'events', horizon] as const,
  anteriors: (horizon: string, n: number) => ['junta', 'events', 'anteriors', horizon, n] as const,
}

/** Les dates van entre cometes: dins d'un `or`, PostgREST llegiria els punts com a separadors. */
export function obertsDesDe(horizon: string): string {
  const ara = new Date(Date.parse(horizon) + JUNTA_BACK_MS).toISOString()
  return `starts_at.gte."${horizon}",ends_at.gte."${ara}"`
}

export async function fetchJuntaEvents(horizon: string, limit = 20): Promise<EventRow[]> {
  return unwrapAs<EventRow[]>(
    supabase
      .from('events_public')
      .select(COLUMNS)
      .or(obertsDesDe(horizon))
      .neq('tipo', 'reunio')
      .order('starts_at', { ascending: true })
      // El mateix desempat que `junta_home()`.
      .order('id', { ascending: true })
      .limit(limit),
  )
}

/** El complement exacte d'`obertsDesDe`. */
export function acabatsAbansDe(horizon: string): string {
  const ara = new Date(Date.parse(horizon) + JUNTA_BACK_MS).toISOString()
  return `ends_at.lt."${ara}",ends_at.is.null`
}

/** Els anteriors, del més recent enrere, sense límit de dies (issue #29). */
export async function fetchJuntaAnteriors(horizon: string, n: number): Promise<EventRow[]> {
  return unwrapAs<EventRow[]>(
    supabase
      .from('events_public')
      .select(COLUMNS)
      .lt('starts_at', horizon)
      .or(acabatsAbansDe(horizon))
      .neq('tipo', 'reunio')
      .order('starts_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(n),
  )
}
