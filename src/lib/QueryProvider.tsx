import { QueryClientProvider } from '@tanstack/react-query'
import { type ReactNode, useEffect, useState } from 'react'

import { APP_REVALIDATE, appRevalidate } from './pwa'
import { createQueryClient } from './queryClient'
import { forgetSigned, invalidateData } from './signedQuery'
import { type Removed, STORAGE_REMOVED, storageRemovals } from './storage'

/**
 * El client viu a l'estat perquè cada test en tingui un. L'interval invalida el que
 * caduca per hora, menys les URL signades; l'esborrat d'un objecte s'anuncia per
 * esdeveniment.
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(createQueryClient)

  useEffect(() => {
    const refresh = (): void => {
      void invalidateData(client)
    }
    const forget = (event: Event): void => {
      const { bucket, paths } = (event as CustomEvent<Removed>).detail
      forgetSigned(client, bucket, paths)
    }
    appRevalidate.addEventListener(APP_REVALIDATE, refresh)
    storageRemovals.addEventListener(STORAGE_REMOVED, forget)
    return () => {
      appRevalidate.removeEventListener(APP_REVALIDATE, refresh)
      storageRemovals.removeEventListener(STORAGE_REMOVED, forget)
    }
  }, [client])

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
