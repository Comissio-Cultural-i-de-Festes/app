import { useQuery } from '@tanstack/react-query'

import { useAvailability } from '@/lib/useAvailability'

import {
  type Bounds,
  type Period,
  type RankingRow,
  type SchoolRow,
  cursPeriod,
  fetchPeriods,
  fetchRanking,
  fetchSchools,
  periodBounds,
  periodIsCurrent,
  hourFloorIso,
  positionDeltas,
  rankingKeys,
  weekAgoIso,
} from './api'

/**
 * Els períodes són quatre files que la junta edita potser un cop l'any, així
 * que val la pena guardar-los durant una sessió en lloc de tornar-los a
 * demanar amb la resta a cada focus.
 */
const PERIODS_STALE_MS = 30 * 60_000

export function usePeriods() {
  return useQuery({
    queryKey: rankingKeys.periods(),
    queryFn: fetchPeriods,
    staleTime: PERIODS_STALE_MS,
  })
}

/** La pestanya on s'obre el rànquing. Per als límits d'avisos cal `cursPeriod`. */
export function defaultPeriod(periods: readonly Period[] | undefined): Period | null {
  return periods?.[0] ?? null
}

/**
 * `llest` és necessari: sense períodes `des_de` és null i es llegiria tot l'històric.
 */
export function useCurs(): {
  readonly des_de: string | null
  readonly fins_a: string | null
  readonly llest: boolean
} {
  const periods = usePeriods()
  const bounds = periodBounds(cursPeriod(periods.data))
  return { des_de: bounds.from, fins_a: bounds.to, llest: periods.isSuccess }
}

export interface Board {
  readonly rows: readonly RankingRow[]
  readonly schools: readonly SchoolRow[]
  /**
   * Posicions guanyades o perdudes des de la setmana passada, positiu si puja.
   * Buit per a un període que ha acabat.
   */
  readonly deltas: ReadonlyMap<string, number>
  /**
   * Punts que ha pres cada escola en els últims set dies. Buit per a un període
   * que ha acabat.
   */
  readonly weekly: ReadonlyMap<string, number>
  /** Encara pot arribar. */
  readonly isPending: boolean
  /** Fallat, sense xarxa o sense resposta. */
  readonly isError: boolean
  readonly messageKey: string
  readonly refetch: () => void
}

const NO_DELTAS: ReadonlyMap<string, number> = new Map()

export function useBoard(period: Period | null): Board {
  const bounds = periodBounds(period)
  const current = periodIsCurrent(period)
  const weekAgo = weekAgoIso()

  const priorBounds: Bounds = { from: bounds.from, to: weekAgo }
  // Límit a ara i no al final del període: hi ha punts amb data d'un esdeveniment
  // futur.
  const weekBounds: Bounds = { from: weekAgo, to: hourFloorIso() }

  const rows = useQuery({
    queryKey: rankingKeys.individual(bounds),
    queryFn: () => fetchRanking(bounds),
  })
  const schools = useQuery({
    queryKey: rankingKeys.schools(bounds),
    queryFn: () => fetchSchools(bounds),
  })
  const prior = useQuery({
    queryKey: rankingKeys.individual(priorBounds),
    queryFn: () => fetchRanking(priorBounds),
    enabled: current,
  })
  const week = useQuery({
    queryKey: rankingKeys.schools(weekBounds),
    queryFn: () => fetchSchools(weekBounds),
    enabled: current,
  })

  const view = useAvailability([rows, schools])

  const deltas =
    current && rows.data && prior.data ? positionDeltas(rows.data, prior.data) : NO_DELTAS

  const weekly =
    current && week.data ? new Map(week.data.map((s) => [s.escola, s.punts_totals])) : NO_DELTAS

  return {
    rows: rows.data ?? [],
    schools: schools.data ?? [],
    deltas,
    weekly,
    // El moviment va a part perquè la taula no l'esperi. `useAvailability` compta la
    // pausa sense xarxa.
    isPending: view.loading,
    isError: view.unavailable,
    messageKey: view.messageKey,
    refetch: view.retry,
  }
}
