import { QueryClient } from '@tanstack/react-query'

import { isPermanent } from './db'
import { withSignedDefaults } from './signedQuery'

const MINUTE = 60_000

/** Exportat per a les pantalles que han de dir quant de vell és el que mostren. */
export const STALE_TIME_MS = MINUTE

/**
 * Valors per defecte de totes les consultes de l'app.
 *
 * El problema: un telèfon que fa un dia que és a la butxaca, obert a la porta
 * d'un esdeveniment, en una xarxa d'una barra de 4G compartida amb dos-cents
 * persones. Mostrar de seguida les dades en memòria cau i refrescar-les
 * després guanya a un spinner cada vegada, però les dades d'un comptador de
 * revelació o d'un número de places lliures caduquen en minuts, no en hores.
 */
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
