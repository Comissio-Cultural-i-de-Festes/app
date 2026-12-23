import { useQuery } from '@tanstack/react-query'

import { doorKeys } from '@/features/door/api'
import { useCurs } from '@/features/ranking/useRanking'

import { fetchPointValues } from './eventFormApi'
import { type Llindars, type Pesos, llegeixNormativa } from './estatAvisos'

/**
 * La normativa dels avisos (migració 84) i la finestra del curs. `llest` espera els períodes i el
 * barem: abans els llindars valen zero i tothom sortiria `ok`.
 */
export function useNormativa(): {
  readonly pesos: Pesos
  readonly llindars: Llindars
  readonly des_de: string | null
  readonly fins_a: string | null
  readonly llest: boolean
} {
  const values = useQuery({ queryKey: doorKeys.pointValues(), queryFn: fetchPointValues })
  const curs = useCurs()

  return {
    ...llegeixNormativa(values.data),
    des_de: curs.des_de,
    fins_a: curs.fins_a,
    llest: curs.llest && values.isSuccess,
  }
}
