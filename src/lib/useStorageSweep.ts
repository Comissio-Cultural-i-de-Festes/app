import { useEffect } from 'react'

import { sweepStorage } from './storage'
import { sweepDue, sweepMarkKey } from './sweep'

/**
 * L'escombrada de Storage, un cop al dia per persona i mòbil. Espera vint segons per no competir
 * amb la primera pantalla. La marca només es posa si s'ha pogut preguntar.
 */

const DELAY_MS = 20_000

function readMark(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeMark(key: string, now: number): void {
  try {
    localStorage.setItem(key, String(now))
  } catch {
    // Vegeu a dalt: sense marca s'escombra a la propera obertura.
  }
}

export function useStorageSweep(userId: string | null | undefined): void {
  useEffect(() => {
    if (userId === null || userId === undefined || userId === '') return
    const key = sweepMarkKey(userId)
    if (!sweepDue(readMark(key), Date.now())) return

    const timer = window.setTimeout(() => {
      if (!navigator.onLine) return
      void sweepStorage().then((removed) => {
        if (removed !== null) writeMark(key, Date.now())
      })
    }, DELAY_MS)

    return () => {
      window.clearTimeout(timer)
    }
  }, [userId])
}
