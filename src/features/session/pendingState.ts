import { createContext, useState } from 'react'
import { useLocation } from 'react-router'

import { useMyProfile } from './useMyProfile'

/**
 * Si hi ha banda de pendent i si està plegada. En un fitxer a part pel fast refresh, i compartit
 * perquè `TabLayout` ho ha de saber. Només la paret recorda com s'ha deixat.
 */

const KEY = 'comi.pending.collapsed'

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    // Safari en privat llança en llegir. Desplegada és el pitjor cas
    // acceptable; no poder pintar la banda, no.
    return false
  }
}

function writeCollapsed(collapsed: boolean): void {
  try {
    localStorage.setItem(KEY, collapsed ? '1' : '0')
  } catch {
    /* El plec és una comoditat. Si no es pot desar, la banda encara funciona. */
  }
}

/** Cert amb la banda desplegada, que ja porta el botó del codi. */
export const BandaObertaContext = createContext(false)

export function usePendingBanner() {
  const { data: profile } = useMyProfile()
  const { pathname, key } = useLocation()
  const paret = pathname === '/'
  const [aLaParet, setALaParet] = useState(readCollapsed)
  const [obertaA, setObertaA] = useState<string | null>(null)
  const collapsed = paret ? aLaParet : obertaA !== key

  return {
    /** Si hi ha banda. `'baixa'` no en té: vegeu la nota de dalt. */
    showing: profile?.estat === 'pendent',
    collapsed,
    collapse: (next: boolean) => {
      if (!paret) {
        setObertaA(next ? null : key)
        return
      }
      setALaParet(next)
      writeCollapsed(next)
    },
  }
}
