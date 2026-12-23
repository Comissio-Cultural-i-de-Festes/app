import type { AvisCompte, AvisPeriode } from './avisosApi'
import { type Pesos, pesDe } from './estatAvisos'

/**
 * Avisos vius per persona aquest curs i el seu pes. Es compta al client, amb les columnes justes i
 * sense notes. La finestra ha de ser la de `private.periode_curs()`. Un avís retirat no compta.
 */

/**
 * Si una fila és d'aquest curs. Ho fan servir `compta()` i la fitxa. Qualsevol extrem pot ser
 * `null`, i el final és exclusiu, com a `avisa()`.
 */
export function dinsDelCurs(
  created_at: string,
  des_de: string | null,
  fins_a: string | null,
): boolean {
  if (des_de !== null && created_at < des_de) return false
  if (fins_a !== null && created_at >= fins_a) return false
  return true
}

/** Agrupa per persona dins la finestra i suma pesos (migració 84), no gravetats. */
export function compta(
  files: readonly AvisPeriode[],
  des_de: string | null,
  fins_a: string | null,
  pesos: Pesos,
): Map<string, AvisCompte> {
  const out = new Map<string, AvisCompte>()

  for (const fila of files) {
    if (fila.retirat_at !== null) continue
    // Un proposat no compta fins que es valida (migració 93).
    if (fila.validat_at === null) continue
    if (!dinsDelCurs(fila.created_at, des_de, fins_a)) continue

    const abans = out.get(fila.user_id)
    out.set(fila.user_id, {
      quants: (abans?.quants ?? 0) + 1,
      pes: (abans?.pes ?? 0) + pesDe(fila.gravetat, pesos),
    })
  }

  return out
}
