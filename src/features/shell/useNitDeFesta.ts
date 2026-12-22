import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { type EventRow, homeKeys, horizonIso } from '@/features/home/api'
import { useNit } from '@/ui/nit'

import { esNitDeFesta } from './nitDeFesta'

/**
 * L'app fosca mentre dura la festa, mirat des de l'arrel.
 *
 * MIRA LA CAU I NO DEMANA RES (`enabled: false`). La llista és la de l'Inici,
 * que l'arrencada ja porta per a tothom; tornar-la a demanar des d'aquí seria
 * una petició més des de l'escàner, que és on menys en sobren. Si encara no hi
 * és, l'app és de dia i es torna a mirar quan arribi.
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

  const events = useQuery<EventRow[]>({
    queryKey: homeKeys.upcoming(horizonIso(now)),
    enabled: false,
  })

  useNit(esNitDeFesta(events.data ?? [], now))
}
