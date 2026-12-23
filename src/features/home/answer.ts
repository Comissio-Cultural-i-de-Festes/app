import type { AttendanceState } from '@/lib/model'

import { type EventSummary, FACES, type Face, isGoing, summaryOf } from './summary'

/**
 * Aplica la meva resposta al resum abans que el servidor confirmi, mantenint l'ordre de
 * cares del servidor.
 */
export function withMyAnswer(
  summaries: readonly EventSummary[],
  eventId: string,
  userId: string,
  estado: AttendanceState,
  now: Date,
  avatar: string | null,
): EventSummary[] {
  const before = summaryOf(summaries, eventId)
  const was = isGoing(before.mine)
  const is = isGoing(estado)
  const at = before.mine_at ?? now.toISOString()

  const others = before.faces.filter((f) => f.user_id !== userId)
  const mineFace = before.faces.find((f) => f.user_id === userId)
  const faces =
    is && !(was && mineFace === undefined)
      ? placeFace(others, before.going - (was ? 1 : 0), {
          user_id: userId,
          avatar_url: mineFace?.avatar_url ?? avatar,
          created_at: at,
        })
      : others

  const after: EventSummary = {
    ...before,
    going: before.going - (was ? 1 : 0) + (is ? 1 : 0),
    attended:
      before.attended - (before.mine === 'asistio' ? 1 : 0) + (estado === 'asistio' ? 1 : 0),
    mine: estado,
    mine_at: at,
    faces,
  }
  return summaries.some((s) => s.event_id === eventId)
    ? summaries.map((s) => (s.event_id === eventId ? after : s))
    : [...summaries, after]
}

/**
 * La més nova primer i, a igual hora, per id. Darrere de l'última només si no en queda
 * cap d'amagada.
 */
function placeFace(others: readonly Face[], othersGoing: number, mine: Face): Face[] {
  const later = (a: Face, b: Face) => {
    const d = Date.parse(b.created_at) - Date.parse(a.created_at)
    return d !== 0 ? d < 0 : a.user_id < b.user_id
  }
  const index = others.findIndex((f) => later(mine, f))
  if (index === -1 && othersGoing > others.length) return [...others]
  const at = index === -1 ? others.length : index
  return [...others.slice(0, at), mine, ...others.slice(at)].slice(0, FACES)
}

/**
 * Restaura només aquest esdeveniment: la consulta la comparteixen altres respostes en
 * vol.
 */
export function restoreEvent(
  summaries: readonly EventSummary[],
  eventId: string,
  previous: EventSummary | undefined,
): EventSummary[] {
  const others = summaries.filter((s) => s.event_id !== eventId)
  if (previous === undefined) return others
  return others.length === summaries.length
    ? [...summaries, previous]
    : summaries.map((s) => (s.event_id === eventId ? previous : s))
}

/** Les assistències: ja són aquí, encara poden arribar, o no arribaran sense que passi alguna cosa. */
export type AnswersState = 'known' | 'waiting' | 'unavailable'

export type HomeCta = 'waiting' | 'unknown' | 'checkin' | 'going' | 'queued' | 'requested' | 'join'

/**
 * Amb llista d'espera o sol·licitud no hi ha botó. Sense assistències no s'ofereix res,
 * perquè l'upsert trepitjaria la fila. Amb la festa en marxa, qui no ha contestat pot
 * fitxar.
 */
export function homeCta(
  mine: AttendanceState | null,
  canCheckIn: boolean,
  answers: AnswersState,
  live = false,
): HomeCta {
  if (answers === 'waiting') return 'waiting'
  if (answers === 'unavailable') return 'unknown'
  if (mine === 'espera') return 'queued'
  if (mine === 'sollicitat') return 'requested'
  if (canCheckIn && (mine === 'si' || mine === 'potser')) return 'checkin'
  if (canCheckIn && live && mine === null) return 'checkin'
  if (mine === 'si' || mine === 'asistio') return 'going'
  return 'join'
}
