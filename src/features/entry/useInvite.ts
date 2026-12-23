import { useEffect, useState } from 'react'

import { rpc } from '@/lib/supabase'

/**
 * El codi d'invitació ve a la query. Qui té l'enllaç del grup entra; el domini de
 * correu deixaria entrar tot el campus.
 */

export const INVITE_PARAM = 'codi'

export type InviteState =
  | { status: 'checking' }
  /** No hi ha cap codi a la URL. */
  | { status: 'none' }
  /**
   * No es diu per què falla: `invite_preview` no ho revela per no permetre sondejar
   * codis.
   */
  | { status: 'invalid' }
  /** Hi ha codi però no s'ha pogut comprovar: no s'ha de dir que no val. */
  | { status: 'unverified' }
  | { status: 'valid'; code: string; expiresAt: Date | null }

interface PreviewResult {
  valid: boolean
  expires_at?: string | null
}

export function readInviteCode(search = window.location.search): string | null {
  const code = new URLSearchParams(search).get(INVITE_PARAM)
  return code && code.trim() !== '' ? code.trim() : null
}

export function useInvite(): InviteState {
  // Que no hi ha codi a la URL es coneix al primer render, així que és l'estat
  // inicial, i no una cosa que un efecte descobreix un frame després.
  const [state, setState] = useState<InviteState>(() =>
    readInviteCode() === null ? { status: 'none' } : { status: 'checking' },
  )

  useEffect(() => {
    const code = readInviteCode()
    if (code === null) return

    let cancelled = false
    void (async () => {
      const { data, error } = await rpc<PreviewResult>('invite_preview', { p_codi: code })
      if (cancelled) return

      if (error) {
        setState({ status: 'unverified' })
        return
      }
      if (!data?.valid) {
        setState({ status: 'invalid' })
        return
      }

      setState({
        status: 'valid',
        code,
        expiresAt: data.expires_at ? new Date(data.expires_at) : null,
      })
    })()

    return () => {
      cancelled = true
    }
  }, [])

  return state
}
