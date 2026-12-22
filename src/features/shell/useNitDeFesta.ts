import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'

import { fetchUpcoming, homeKeys, horizonIso } from '@/features/home/api'
import { useNit } from '@/ui/nit'

import { esNitDeFesta } from './nitDeFesta'

/**
 * A la fitxa demana la llista de la paret, perquè qui hi arriba per un enllaç no la té.
 * A l'escàner no.
 */

const MINUTE = 60_000

export function useNitDeFesta(): void {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = window.setInterval(() => {
      setNow(Date.now())
    }, MINUTE)
    return () => {
      window.clearInterval(tick)
    }
  }, [])

  const { pathname } = useLocation()
  const horizon = horizonIso(now)
  const events = useQuery({
    queryKey: homeKeys.upcoming(horizon),
    queryFn: () => fetchUpcoming(horizon),
    enabled: pathname.startsWith('/esdeveniment/'),
    // La clau porta l'hora: sense la llista d'abans, a cada hora en punt es faria de dia.
    placeholderData: keepPreviousData,
  })

  useNit(esNitDeFesta(events.data ?? [], now))
}
