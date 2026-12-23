import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { invalidateAccess } from '@/lib/signedQuery'
import { supabase } from '@/lib/supabase'

import { discardInvite, pendingInvite, rememberInvite } from './pendingInvite'
import { readInviteCode } from './useInvite'

/**
 * Bescanvia la invitació en haver-hi sessió. Només són definitius la resposta de la funció i el
 * 42501; la resta es reintenta amb esperes. `invalidateAccess` va sense `await`: sense xarxa no
 * acaba.
 */

/** Les esperes entre intents: uns set minuts en total. */
const BACKOFF_MS = [5_000, 10_000, 20_000, 40_000, 60_000, 120_000, 180_000] as const
/** Prou per a una porta lenta, poc per a una que no contestarà. */
const ATTEMPT_TIMEOUT_MS = 15_000

interface RedeemResult {
  readonly ok: boolean
}

export function useRedeemFromLink(userId: string | null): void {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (userId === null) return
    const code = readInviteCode() ?? pendingInvite()
    if (code === null) return

    rememberInvite(code)

    let settled = false
    let inFlight = false
    let tries = 0
    let timer: ReturnType<typeof setTimeout> | undefined

    const attempt = async () => {
      if (settled || inFlight) return
      inFlight = true
      clearTimeout(timer)
      const abort = new AbortController()
      const limit = setTimeout(() => {
        abort.abort()
      }, ATTEMPT_TIMEOUT_MS)
      const { data, error } = await supabase
        .rpc('redeem_invite', { p_codi: code })
        .abortSignal(abort.signal)
      clearTimeout(limit)
      inFlight = false
      if (settled) return

      if (data === null && error?.code !== '42501') {
        const wait = BACKOFF_MS[tries]
        tries += 1
        if (wait !== undefined) {
          timer = setTimeout(() => void attempt(), wait)
        }
        return
      }

      settled = true
      // El codi només s'esborra quan hi ha resposta.
      discardInvite()
      if ((data as RedeemResult | null)?.ok === true) void invalidateAccess(queryClient)
    }

    const again = () => {
      if (document.visibilityState === 'hidden') return
      void attempt()
    }

    window.addEventListener('online', again)
    document.addEventListener('visibilitychange', again)
    void attempt()

    return () => {
      // `redeem_invite` és idempotent per a qui ja és actiu: el muntatge següent pot reintentar-ho.
      settled = true
      clearTimeout(timer)
      window.removeEventListener('online', again)
      document.removeEventListener('visibilitychange', again)
    }
  }, [userId, queryClient])
}
