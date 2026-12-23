import { useEffect, useState } from 'react'

import {
  type Availability,
  type QueryState,
  availabilityKey,
  availabilityOf,
  isWaiting,
} from './availability'
import { useOnline } from './useOnline'

/**
 * Posa el rellotge i el reintent a sobre d'`availability.ts`. Als deu segons surt el missatge sense
 * cancel·lar res, i reintentar torna a comptar. Amb el mateix `clock`, dues portes encaixades
 * compten des del mateix moment.
 */

export const STALL_MS = 10_000

interface Watched extends QueryState {
  readonly error: unknown
  readonly refetch: (options?: { readonly cancelRefetch?: boolean }) => Promise<unknown>
}

export interface View {
  readonly state: Availability
  /** Encara pot arribar: esquelet. */
  readonly loading: boolean
  /** No arribarà sense que passi alguna cosa: missatge i reintentar. */
  readonly unavailable: boolean
  readonly messageKey: string
  readonly retry: () => void
}

/** `round` reinicia el compte en un reintent amb la petició encara a l'aire. */
/** El comptador treu l'entrada amb l'últim; si quedés, el pròxim naixeria ja sense resposta. */
interface Clock {
  since: number
  users: number
}

const clocks = new Map<string, Clock>()

function join(clock: string): Clock {
  const shared = clocks.get(clock) ?? { since: Date.now(), users: 0 }
  shared.users += 1
  clocks.set(clock, shared)
  return shared
}

function leave(clock: string, shared: Clock): void {
  shared.users -= 1
  // Només si encara és la mateixa: un reintent l'ha pogut substituir.
  if (shared.users <= 0 && clocks.get(clock) === shared) clocks.delete(clock)
}

export function useStalled(waiting: boolean, round = 0, ms = STALL_MS, clock?: string): boolean {
  const episode = waiting ? round : -1
  const [seen, setSeen] = useState(episode)
  const [stalled, setStalled] = useState(false)

  // Durant el render, perquè el primer frame de l'espera nova ja sigui bo.
  if (seen !== episode) {
    setSeen(episode)
    setStalled(false)
  }

  useEffect(() => {
    if (episode < 0) return
    const shared = clock === undefined ? null : join(clock)
    const since = shared?.since ?? Date.now()
    const id = setTimeout(
      () => {
        setStalled(true)
      },
      Math.max(0, since + ms - Date.now()),
    )
    return () => {
      clearTimeout(id)
      if (clock !== undefined && shared !== null) leave(clock, shared)
    }
  }, [episode, ms, clock])

  return waiting && stalled
}

export function useAvailability(
  watched: Watched | readonly Watched[],
  { clock }: { readonly clock?: string } = {},
): View {
  const queries: readonly Watched[] = Array.isArray(watched) ? watched : [watched]
  const [round, setRound] = useState(0)
  const stalled = useStalled(isWaiting(queries), round, STALL_MS, clock)
  const online = useOnline()
  const state = availabilityOf(queries, stalled, online)
  const error = queries.find((q) => q.status === 'error')?.error ?? null

  return {
    state,
    loading: state === 'loading',
    unavailable: state === 'offline' || state === 'stalled' || state === 'failed',
    messageKey: availabilityKey(state, error),
    retry: () => {
      if (clock !== undefined) clocks.delete(clock)
      setRound((n) => n + 1)
      // React Query no cancel·la una primera petició penjada sense dades; la resta es tornen a
      // demanar.
      for (const q of queries) void q.refetch({ cancelRefetch: true })
    },
  }
}
