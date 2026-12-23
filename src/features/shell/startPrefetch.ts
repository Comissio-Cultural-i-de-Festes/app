import type { QueryClient } from '@tanstack/react-query'

import { doorKeys } from '@/features/door/api'
import {
  type EventRow,
  fetchPrevious,
  fetchSummaries,
  fetchUpcoming,
  homeKeys,
  horizonIso,
} from '@/features/home/api'
import { dayStartIso } from '@/features/home/summary'
import { avisosKeys, fetchAvisComptes, fetchProposats } from '@/features/junta/avisosApi'
import { fetchPointValues } from '@/features/junta/eventFormApi'
import { fetchJuntaEvents, juntaEventKeys, juntaHorizonIso } from '@/features/junta/eventsApi'
import { fetchJuntaHome, juntaHomeKeys } from '@/features/junta/homeApi'
import { fetchHoresPendents, horesKeys } from '@/features/junta/horesApi'
import { fetchMeetings, meetingListKeys } from '@/features/junta/meetingsApi'
import { fetchAllMembers, memberKeys } from '@/features/junta/membersApi'
import { fetchPendentsEsperen, pendentsKeys } from '@/features/junta/pendentsApi'
import { fetchNights, photoKeys } from '@/features/photos/api'
import { fetchStreak, profileScreenKeys } from '@/features/profile/api'
import {
  type Period,
  cursPeriod,
  fetchPeriods,
  fetchRanking,
  fetchSchools,
  periodBounds,
  rankingKeys,
} from '@/features/ranking/api'

/**
 * Llança en paral·lel amb el perfil les consultes de cada pantalla. Cal fer servir les mateixes
 * claus i funcions que les pantalles; ho comprova `startPrefetch.test.tsx`.
 */

export async function prefetchHome(client: QueryClient, userId: string): Promise<void> {
  const horizon = horizonIso()

  await Promise.all([
    client.prefetchQuery({
      queryKey: homeKeys.upcoming(horizon),
      queryFn: () => fetchUpcoming(horizon),
    }),
    client.prefetchQuery({
      queryKey: homeKeys.previous(horizon),
      queryFn: () => fetchPrevious(horizon),
    }),
    client.prefetchQuery({ queryKey: rankingKeys.periods(), queryFn: fetchPeriods }),
    // Si no, la targeta de la ratxa es demana molt tard.
    client.prefetchQuery({
      queryKey: profileScreenKeys.streak(userId),
      queryFn: fetchStreak,
    }),
  ])

  const upcoming = client.getQueryData<EventRow[]>(homeKeys.upcoming(horizon))
  const previous = client.getQueryData<EventRow[]>(homeKeys.previous(horizon))
  const periods = client.getQueryData<Period[]>(rankingKeys.periods())

  const second: Promise<void>[] = []
  // Les nits, com `useExitOffer`: només si hi ha un esdeveniment anterior.
  if (previous?.[0] !== undefined) {
    second.push(client.prefetchQuery({ queryKey: photoKeys.nights(), queryFn: fetchNights }))
  }
  if (upcoming !== undefined && previous !== undefined) {
    // L'ordre és el de `useHome`: la clau porta els ids tal qual.
    const ids = [...upcoming, ...previous].map((e) => e.id)
    const desde = dayStartIso(new Date())
    if (ids.length > 0) {
      second.push(
        client.prefetchQuery({
          queryKey: homeKeys.summaries(ids, desde),
          queryFn: () => fetchSummaries(ids, desde),
        }),
      )
    }
  }
  if (periods !== undefined) {
    // La primera fila per `ordre`, com `defaultPeriod`.
    const bounds = periodBounds(periods[0] ?? null)
    second.push(
      client.prefetchQuery({
        queryKey: rankingKeys.individual(bounds),
        queryFn: () => fetchRanking(bounds),
      }),
      client.prefetchQuery({
        queryKey: rankingKeys.schools(bounds),
        queryFn: () => fetchSchools(bounds),
      }),
    )
  }
  await Promise.all(second)
}

/** Només per a la junta: a un soci la RLS li torna buit o 42501. */
export async function prefetchJunta(client: QueryClient): Promise<void> {
  const horizon = juntaHorizonIso()
  await Promise.all([
    client.prefetchQuery({ queryKey: juntaHomeKeys.home(), queryFn: fetchJuntaHome }),
    client.prefetchQuery({
      queryKey: juntaEventKeys.list(horizon),
      queryFn: () => fetchJuntaEvents(horizon),
    }),
    client.prefetchQuery({ queryKey: rankingKeys.periods(), queryFn: fetchPeriods }),
    client.prefetchQuery({ queryKey: horesKeys.pendents(), queryFn: fetchHoresPendents }),
    client.prefetchQuery({ queryKey: pendentsKeys.esperen(), queryFn: fetchPendentsEsperen }),
    client.prefetchQuery({ queryKey: doorKeys.pointValues(), queryFn: fetchPointValues }),
    client.prefetchQuery({ queryKey: memberKeys.list(), queryFn: fetchAllMembers }),
    client.prefetchQuery({ queryKey: meetingListKeys.list(), queryFn: fetchMeetings }),
    client.prefetchQuery({ queryKey: avisosKeys.proposats(), queryFn: fetchProposats }),
  ])

  // El comptador d'avisos depèn de la finestra del curs, que surt dels períodes.
  const periods = client.getQueryData<Period[]>(rankingKeys.periods())
  if (periods === undefined) return
  const desDe = periodBounds(cursPeriod(periods)).from
  await client.prefetchQuery({
    queryKey: avisosKeys.comptes(desDe),
    queryFn: () => fetchAvisComptes(desDe),
  })
}
