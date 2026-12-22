import { QueryClientProvider } from '@tanstack/react-query'
import { type ReactNode, useEffect, useState } from 'react'

import { APP_REVALIDATE, appRevalidate } from './pwa'
import { createQueryClient } from './queryClient'
import { forgetSigned, invalidateData } from './signedQuery'
import { type Removed, STORAGE_REMOVED, storageRemovals } from './storage'

/**
 * El client viu a l'estat, no en una constant de mòdul, perquè un test pugui
 * muntar-ne un de nou i dos tests no vegin la memòria cau l'un de l'altre.
 *
 * La subscripció és la meitat horària de la caducitat. React Query ja torna
 * a demanar en tornar el focus i en recuperar la connexió; el que no pot
 * saber és l'app que ha estat oberta sobre una taula tota la tarda mentre
 * passava una hora de revelació.
 *
 * Tot menys les URL d'imatge signades. Invalidar-les també tornava a signar
 * cada portada i cada cara cada cop que el telèfon sortia de la butxaca, i
 * una signatura nova és una URL nova que el navegador baixa sencera; vegeu
 * `signedQuery.ts`.
 *
 * I quan s'esborra un objecte, la seva URL signada se'n va amb ell: `storage.ts`
 * no arriba a aquest client, així que n'anuncia l'esborrat i aquí s'escolta.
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
