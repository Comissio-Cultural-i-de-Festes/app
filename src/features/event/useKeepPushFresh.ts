import { useEffect } from 'react'

import { useUserId } from '@/features/session/useUserId'

import { ensureSubscriptionSaved, pushGranted } from './push'

/**
 * Repassa la subscripció de push en arrencar, des de l'arrel: si la clau VAPID ha canviat, els
 * avisos es perden. Només amb el permís ja concedit.
 */
let checkedFor: string | null = null

export function useKeepPushFresh(): void {
  const userId = useUserId()

  useEffect(() => {
    const run = () => {
      if (checkedFor === userId || !pushGranted()) return
      void ensureSubscriptionSaved().then((ok) => {
        if (ok) checkedFor = userId
      })
    }
    run()
    window.addEventListener('online', run)
    return () => window.removeEventListener('online', run)
  }, [userId])
}

/** Només per a les proves: cada cas arrenca com una sessió nova. */
export function resetKeepPushFresh(): void {
  checkedFor = null
}
