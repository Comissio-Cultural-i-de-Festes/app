import { unwrapAs } from '@/lib/db'
import type { Abast } from '@/lib/model'
import { supabase } from '@/lib/supabase'

/**
 * Les reunions de junta i de comi. Primer les fetes sense tancar, després les convocades i després
 * les tancades. S'ordena aquí perquè PostgREST no ordena per expressions.
 */

export interface MeetingRow {
  readonly id: string
  readonly titulo: string | null
  readonly starts_at: string
  readonly ubicacion: string | null
  readonly abast: Abast
  readonly tancada_at: string | null
  readonly acta: string | null
  readonly puntos: number
}

export const meetingListKeys = {
  list: () => ['junta', 'meetings'] as const,
}

const COLUMNS = 'id, titulo, starts_at, ubicacion, abast, tancada_at, acta, puntos'

/** Quina reunió demana alguna cosa, i en quin ordre. Vegeu el bloc de dalt. */
export function byWhatNeedsYou(rows: readonly MeetingRow[], now = Date.now()): MeetingRow[] {
  const rank = (m: MeetingRow) => {
    if (m.tancada_at !== null) return 2
    return new Date(m.starts_at).getTime() <= now ? 0 : 1
  }

  return [...rows].sort((a, b) => {
    const byRank = rank(a) - rank(b)
    if (byRank !== 0) return byRank
    const ta = new Date(a.starts_at).getTime()
    const tb = new Date(b.starts_at).getTime()
    // Les convocades van cap endavant —la de dilluns abans que la del mes que
    // ve—; les altres dues cap enrere, perquè el que es busca és l'última.
    return rank(a) === 1 ? ta - tb : tb - ta
  })
}

export async function fetchMeetings(): Promise<MeetingRow[]> {
  const rows = await unwrapAs<MeetingRow[]>(
    supabase
      .from('events_public')
      .select(COLUMNS)
      .eq('tipo', 'reunio')
      .eq('published', true)
      // 120 dies: el que és més antic ja no es tanca.
      .gte('starts_at', new Date(Date.now() - 120 * 86_400_000).toISOString())
      .order('starts_at', { ascending: false })
      .limit(20),
  )
  return byWhatNeedsYou(rows)
}
