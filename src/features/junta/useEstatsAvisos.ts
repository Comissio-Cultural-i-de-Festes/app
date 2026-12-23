import { useQuery } from '@tanstack/react-query'

import { avisosKeys, fetchAvisComptes } from './avisosApi'
import { compta } from './avisosCompte'
import { type EstatAvis, quantsPerEstat } from './estatAvisos'
import { fetchAllMembers, memberKeys } from './membersApi'
import { useNormativa } from './useNormativa'

/**
 * Quanta gent hi ha a cada escaló, per al rebedor. Només actius. Mentre `llest` és fals no es pot
 * dir «ningú».
 */
export function useEstatsAvisos(): {
  readonly perEstat: Readonly<Record<EstatAvis, number>>
  /** Els actius que són en algun escaló per sobre d'`ok`. */
  readonly marcats: number
  readonly llest: boolean
} {
  const members = useQuery({ queryKey: memberKeys.list(), queryFn: fetchAllMembers })
  const { pesos, llindars, des_de, fins_a, llest } = useNormativa()
  const comptes = useQuery({
    queryKey: avisosKeys.comptes(des_de),
    queryFn: () => fetchAvisComptes(des_de),
    enabled: llest,
  })

  const actius = new Set((members.data ?? []).filter((m) => m.estat === 'actiu').map((m) => m.id))
  const comptats = compta(comptes.data ?? [], des_de, fins_a, pesos)
  for (const id of comptats.keys()) if (!actius.has(id)) comptats.delete(id)

  const marcatsPerEstat = quantsPerEstat(comptats, llindars)
  const marcats = marcatsPerEstat.avis + marcatsPerEstat.risc + marcatsPerEstat.expulsio

  return {
    perEstat: { ok: actius.size - marcats, ...marcatsPerEstat },
    marcats,
    llest: llest && comptes.isSuccess && members.isSuccess,
  }
}
