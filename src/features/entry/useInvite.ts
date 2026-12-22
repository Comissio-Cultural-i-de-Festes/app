import { useEffect, useState } from 'react'

import { rpc } from '@/lib/supabase'

/**
 * La invitació amb què ha arribat la persona.
 *
 * La junta enganxa un enllaç al grup de WhatsApp, així que el codi viatja a la
 * query string. Qui és al grup té l'enllaç; qui no hi és, no. Aquesta és tota
 * la porta, i és una traducció fidel de la regla real de socis: el domini de
 * correu deixaria entrar els 3.500 estudiants del campus.
 */

export const INVITE_PARAM = 'codi'

export type InviteState =
  | { status: 'checking' }
  /** No hi ha cap codi a la URL. */
  | { status: 'none' }
  /** Hi havia un codi i el servidor no l'ha acceptat.
   *
   *  Quina de les quatre raons (mai no ha existit, revocat, esgotat, caducat)
   *  és desconeguda, i això és deliberat: `invite_preview` respon igual a les
   *  quatre perquè un codi no es pugui sondejar per haver estat real alguna
   *  vegada. Però *que* ha fallat sí que es pot saber aquí, des de la URL, i
   *  dir-ho no filtra res que la pantalla no filtri ja mostrant la variant
   *  convidada quan un codi és bo. Unificar això amb `none` era l'error: algú
   *  que arribava amb l'enllaç de WhatsApp de la setmana passada veia la
   *  pantalla de «demana accés» sense cap indici que l'enllaç que havia fet
   *  servir havia fallat. */
  | { status: 'invalid' }
  /** Hi havia un codi però la pregunta no va obtenir resposta: sense senyal, o
   *  un servidor que no va contestar. Dir-hi «ja no és vàlid» aquí enviava la
   *  gent a demanar un enllaç que no els feia falta. Del codi no se'n sap res,
   *  així que la porta el mostra tal com ha arribat i deixa que decideixi el
   *  canvi. */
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
