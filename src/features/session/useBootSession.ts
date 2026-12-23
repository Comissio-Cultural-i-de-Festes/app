import {
  type AuthChangeEvent,
  type Session,
  isAuthRetryableFetchError,
} from '@supabase/supabase-js'
import { useEffect, useEffectEvent, useState } from 'react'

import { supabase } from '@/lib/supabase'

/**
 * La sessió desada, abans de decidir quina porta s'ensenya. Sense xarxa i amb el testimoni caducat,
 * supabase-js torna `session: null` al cap d'uns 25 s, i això no és haver sortit (`unreachable`).
 * Quan torna la xarxa s'entra sol, per `online` o per `TOKEN_REFRESHED`.
 */

export type BootPhase = 'waiting' | 'unreachable' | 'ready'

export interface Boot {
  readonly phase: BootPhase
  readonly session: Session | null
}

/** `null`: hi ha una sessió desada i no s'ha pogut renovar per falta de xarxa. */
async function readSession(): Promise<{ readonly session: Session | null } | null> {
  const { data, error } = await supabase.auth.getSession()
  if (data.session === null && isAuthRetryableFetchError(error)) return null
  return { session: data.session }
}

/** Qui ho fa servir (`App`) hi neteja la cau o el codi d'invitació abans de pintar. */
export interface BootHooks {
  readonly onRead?: (session: Session | null) => void
  readonly onChange?: (event: AuthChangeEvent, next: Session | null) => void
}

export function useBootSession({ onRead, onChange }: BootHooks = {}): Boot {
  const [session, setSession] = useState<Session | null>(null)
  const [phase, setPhase] = useState<BootPhase>('waiting')
  const read = useEffectEvent((next: Session | null) => {
    onRead?.(next)
  })
  const changed = useEffectEvent((event: AuthChangeEvent, next: Session | null) => {
    onChange?.(event, next)
  })

  useEffect(() => {
    let live = true

    void readSession().then((result) => {
      if (!live) return
      if (result === null) {
        setPhase((now) => (now === 'ready' ? now : 'unreachable'))
        return
      }
      read(result.session)
      setSession(result.session)
      setPhase('ready')
    })

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      changed(event, next)
      setSession(next)
      // L'`INITIAL_SESSION` buit d'una renovació sense xarxa no és tancar la sessió.
      if (next !== null || event === 'SIGNED_OUT') setPhase('ready')
    })

    return () => {
      live = false
      sub.subscription.unsubscribe()
    }
  }, [])

  // Només a `unreachable`: amb la sessió oberta, rellegir-la tornaria a disparar el bescanvi de la
  // invitació.
  useEffect(() => {
    if (phase !== 'unreachable') return
    let live = true
    const again = (): void => {
      void readSession().then((result) => {
        if (!live || result === null) return
        read(result.session)
        setSession(result.session)
        setPhase('ready')
      })
    }
    window.addEventListener('online', again)
    return () => {
      live = false
      window.removeEventListener('online', again)
    }
  }, [phase])

  return { phase, session }
}
