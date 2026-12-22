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

/**
 * La primera fila per `ordre`, que és la pestanya on s'obre el rànquing.
 *
 * És una preferència de pantalla i res més: la junta reordena les files i el
 * rànquing s'obre on les han posat. Tot el que hagi de coincidir amb
 * `private.periode_curs()` (el comptador d'avisos, el sostre d'avisos) vol
 * `cursPeriod` en lloc d'aquesta, que filtra per `mena`. Abans es descrivien
 * com la mateixa funció i mai no ho van ser.
 */
export function defaultPeriod(periods: readonly Period[] | undefined): Period | null {
  return periods?.[0] ?? null
}

/**
 * La finestra del curs, i si ja se sap quina és.
 *
 * DOS BLOCS LA DEMANEN des de dues bandes de l'aplicació —el comptador d'avisos
 * de la junta i la targeta d'avisos del perfil— i han de respondre el mateix.
 * És la mateixa raó per la qual `useNormativa` existeix, un pis més avall.
 *
 * `llest` NO ÉS COSMÈTIC. Amb els períodes encara a mig arribar, `des_de` és
 * null, i null vol dir «sense fitar»: una consulta llançada abans d'hora baixa
 * l'històric sencer i el pinta sota una frase que diu «aquest curs». Qui fita
 * per aquesta finestra espera `llest`.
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

/**
 * Classificació d'un període, i com s'ha mogut tot aquesta setmana.
 *
 * El moviment no s'emmagatzema enlloc. És el mateix rànquing demanat una segona
 * vegada amb el rellotge enrere set dies, cosa que costa una petició més i no
 * pot desviar-se de la taula en directe com ho faria una instantània setmanal.
 */
export function useBoard(period: Period | null): Board {
  const bounds = periodBounds(period)
  const current = periodIsCurrent(period)
  const weekAgo = weekAgoIso()

  const priorBounds: Bounds = { from: bounds.from, to: weekAgo }
  // Limitat a ara, no al final del període. Els punts es poden adjuntar a un
  // esdeveniment que encara no ha passat (la junta de vegades atorga punts de
  // preparació per endavant), i tenen la data de l'esdeveniment. Així, un límit
  // superior obert comptaria la nit del mes que ve com a moviment d'aquesta
  // setmana.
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
    // Les dues consultes de moviment no en formen part a propòsit: el tauler es
    // pot fer servir sense elles, i una segona petició lenta no ha de deixar
    // tota la taula darrere d'un spinner.
    //
    // `useAvailability` i no `isPending`: fora de línia totes dues es posen
    // en pausa en lloc de fallar, i la taula deia «Un segon…» mentre no hi
    // havia senyal.
    isPending: view.loading,
    isError: view.unavailable,
    messageKey: view.messageKey,
    refetch: view.retry,
  }
}
