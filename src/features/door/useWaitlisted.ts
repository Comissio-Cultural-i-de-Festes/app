import { useState } from 'react'

import type { RosterRow } from './api'

/**
 * Qui era a la llista d'espera, segons el cens.
 *
 * Es recorda: en fitxar algú, el servidor canvia `espera` per `asistio`, i la
 * targeta es dibuixa després d'això.
 */
export function useWaitlisted(rows: readonly RosterRow[] | undefined): ReadonlySet<string> {
  const [seen, setSeen] = useState<{
    readonly from: readonly RosterRow[] | undefined
    readonly ids: ReadonlySet<string>
  }>({ from: undefined, ids: new Set() })

  if (rows !== seen.from) {
    const ids = new Set(seen.ids)
    for (const row of rows ?? []) {
      if (row.estado === 'espera') ids.add(row.user_id)
      else if (row.estado !== 'asistio') ids.delete(row.user_id)
    }
    setSeen({ from: rows, ids })
  }
  return seen.ids
}
