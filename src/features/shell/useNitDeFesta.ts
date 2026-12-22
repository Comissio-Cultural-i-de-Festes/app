import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'

import { fetchUpcoming, homeKeys, horizonIso } from '@/features/home/api'
import { useNit } from '@/ui/nit'

import { esNitDeFesta } from './nitDeFesta'

/**
 * L'app fosca mentre dura la festa, mirat des de l'arrel.
 *
 * Mira la llista de la paret, que l'arrencada ja porta per a tothom. Només la demana
 * des d'aquí a la fitxa: qui hi arriba per un enllaç no passa per la paret, i la fitxa
 * d'una festa en marxa es quedava de dia. Des de l'escàner no, que és on menys sobren
 * les peticions, i ja és fosc sempre.
 *
 * El rellotge és d'un minut: la festa comença amb l'app oberta a la mà.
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
