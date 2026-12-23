import { useEffect } from 'react'

import { forgetReturn } from './returnTo'

/**
 * Si s'entra sense Google (codi per correu) ja som a la fitxa i la ruta desada sobra. Només en
 * entrar: més tard pot ser `/primer-cop`, que la torna a desar.
 */
export function useForgetReturn(userId: string | null): void {
  useEffect(() => {
    if (userId !== null && window.location.pathname !== '/') forgetReturn()
  }, [userId])
}
