import { QueryClient } from '@tanstack/react-query'

import { isPermanent } from './db'
import { withSignedDefaults } from './signedQuery'

const MINUTE = 60_000

/** Exportat per a les pantalles que han de dir quant de vell és el que mostren. */
export const STALE_TIME_MS = MINUTE

/** Es mostra la cau i es refresca: les places i la revelació caduquen en minuts. */
export function createQueryClient(): QueryClient {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        // Prou llarg perquè canviar entre les dues pestanyes no torni a demanar, prou
        // curt perquè «queden 3 places» no sigui una cosa en què puguis actuar
        // després que deixi de ser certa.
        staleTime: STALE_TIME_MS,
        gcTime: 30 * MINUTE,
        retry: (failureCount, error) => !isPermanent(error) && failureCount < 2,
        // Tots dos importen més aquí que en una app d'escriptori: la pestanya mai no es
        // tanca, es posa en segon pla, i la xarxa va i ve.
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
      },
    },
  })
  // Les URL signades tenen els seus propis temps, lligats a la vida de la firma
  // i no a la de les dades: vegeu `signedQuery.ts`.
  return withSignedDefaults(client)
}
