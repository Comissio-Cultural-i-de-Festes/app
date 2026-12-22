import { IN_PROGRESS_MS } from '@/lib/eventEnd'
import type { Answer, AttendanceState } from '@/lib/model'
import type { EventRow } from '@/lib/schema'
import { DbError, unwrapAs } from '@/lib/db'
import { supabase } from '@/lib/supabase'

import { alCartell, jaHiVamSer } from './finestra'
import type { EventSummary } from './summary'

/**
 * Què llegeix la pantalla d'inici.
 *
 * Una fila de `events_public` és un esdeveniment sencer: la meitat sempre
 * pública més les columnes de detall, que tornen NULL fins a reveal_at perquè
 * la fila filla queda filtrada per la seva pròpia política. Aquí no hi ha cap
 * bifurcació sobre si quelcom està revelat: `revelat` ho diu, i els camps que
 * falten simplement hi són absents.
 */

export type { EventRow }

const EVENT_COLUMNS =
  'id, titulo, tipo, starts_at, teaser, reveal_at, revelat, plazas, ' +
  'precio_cents, puntos, cal_confirmacio, descripcion, ubicacion, ends_at, cover_url'

const HOUR_MS = 3_600_000

/**
 * L'horitzó s'arrodoneix a l'hora per a una clau de cau estable; el marge és a
 * `@/lib/eventEnd`.
 */
export function horizonIso(now: number = Date.now()): string {
  return new Date(Math.floor((now - IN_PROGRESS_MS) / HOUR_MS) * HOUR_MS).toISOString()
}

export const homeKeys = {
  upcoming: (horizon: string) => ['home', 'upcoming', horizon] as const,
  previous: (horizon: string) => ['home', 'previous', horizon] as const,
  /** El prefix de les d'uns esdeveniments, per invalidar-les o trobar-les sigui quin sigui el dia. */
  summariesFor: (eventIds: readonly string[]) => ['home', 'summaries', ...eventIds] as const,
  /** El dia va al final: canvia a mitjanit, i «avui» és un altre recompte. */
  summaries: (eventIds: readonly string[], desde: string) =>
    ['home', 'summaries', ...eventIds, desde] as const,
}

/**
 * L'heroi i tot el que hi ha penjat, en una sola petició. El límit només és un sostre: un
 * pla que en quedés fora no sortiria enlloc.
 */
export async function fetchUpcoming(horizon: string, limit = 20): Promise<EventRow[]> {
  return unwrapAs<EventRow[]>(
    supabase
      .from('events_public')
      .select(EVENT_COLUMNS)
      .eq('published', true)
      .or(alCartell(horizon))
      .order('starts_at', { ascending: true })
      .limit(limit),
  )
}

/** L'esdeveniment més recent que ja ha passat, per a «l'última vegada». */
export async function fetchPrevious(horizon: string): Promise<EventRow[]> {
  return unwrapAs<EventRow[]>(
    supabase
      .from('events_public')
      .select(EVENT_COLUMNS)
      .eq('published', true)
      // L'última vegada que ens vam veure de festa. Una assemblea també és
      // passada, però ningú no la recorda amb una foto.
      .neq('tipo', 'reunio')
      .or(jaHiVamSer(horizon))
      .order('starts_at', { ascending: false })
      .limit(1),
  )
}

/**
 * Una fila per esdeveniment en lloc de centenars. La funció és `security invoker`;
 * `desde` és l'inici d'«avui».
 */
export async function fetchSummaries(
  eventIds: readonly string[],
  desde: string,
): Promise<EventSummary[]> {
  if (eventIds.length === 0) return []
  return unwrapAs<EventSummary[]>(
    supabase.rpc('resum_assistencies', { p_event_ids: [...eventIds], p_desde: desde }),
  )
}

/**
 * Sense `.upsert()`: escriu totes les columnes i el client només pot actualitzar
 * `estado` (migració 12).
 */
export interface AnswerResult {
  /** El que es va registrar de veritat. Demanar 'si' en un esdeveniment ple
   *  acaba aquí com a 'espera'. */
  readonly estado: AttendanceState
  readonly ple: boolean
  /** Lloc a la cua, quan la resposta s'hi ha convertit. */
  readonly posicio: number | null
}

export async function setAnswer(eventId: string, estado: Answer): Promise<AnswerResult> {
  const { data, error } = await supabase.rpc('set_attendance', {
    p_event_id: eventId,
    p_estado: estado,
  })
  if (error) throw new DbError(error)
  return data as unknown as AnswerResult
}

// ── derivat, i provat pel seu compte ──────────────────────────────────────

/**
 * Places lliures encara, o null quan l'esdeveniment no té límit.
 *
 * Mai no és negatiu: un passavolant fitxat a la porta empeny el recompte per
 * sobre del límit legítimament, i «queden -2 places» no és una cosa per
 * mostrar a ningú.
 */
export function placesLeft(event: EventRow, going: number): number | null {
  if (event.plazas === null) return null
  return Math.max(0, event.plazas - going)
}
