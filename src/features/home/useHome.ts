import {
  type QueryClient,
  type QueryKey,
  keepPreviousData,
  onlineManager,
  useIsMutating,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import { eventKeys } from '@/features/event/api'

import {
  type Period,
  type RankingRow,
  type SchoolRow,
  periodBounds,
  rankingKeys,
} from '@/features/ranking/api'
import { viatgerKeys } from '@/features/event/viatgerApi'
import { defaultPeriod, usePeriods } from '@/features/ranking/useRanking'
import { fetchRanking, fetchSchools } from '@/features/ranking/api'
import { type MyProfile, fetchProfile, profileKeys } from '@/features/session/profile'
import { useUserId } from '@/features/session/useUserId'
import type { Answer, AttendanceState } from '@/lib/model'
import { useAvailability } from '@/lib/useAvailability'

import { restoreEvent, withMyAnswer } from './answer'
import {
  type EventRow,
  fetchPrevious,
  fetchSummaries,
  fetchUpcoming,
  homeKeys,
  horizonIso,
  setAnswer,
} from './api'
import { type EventSummary, dayStartIso } from './summary'

export interface Home {
  readonly profile: MyProfile | null
  /** El següent que passa, o el que passa ara mateix. */
  readonly hero: EventRow | null
  /** Tot el que hi ha després de l'heroi, per a «què més ve». */
  readonly rest: readonly EventRow[]
  readonly previous: EventRow | null
  /** Un per esdeveniment de la pantalla: quants hi van, les cares, la meva resposta. */
  readonly summaries: readonly EventSummary[]
  readonly me: RankingRow | null
  readonly total: number
  readonly schools: readonly SchoolRow[]
  readonly period: Period | null
  /** Encara pot arribar: esquelet. */
  readonly isPending: boolean
  /** Fallat, sense xarxa o sense resposta: missatge i reintentar. */
  readonly isError: boolean
  readonly messageKey: string
  readonly refetch: () => void
  /** Les assistències encara poden arribar: el botó espera i no s'avança. */
  readonly answersLoading: boolean
  /** No arribaran sense que passi alguna cosa: el botó no sap què dir. */
  readonly answersUnavailable: boolean
  readonly retryAnswers: () => void
  /** El rànquing encara pot arribar: el bloc reserva el seu lloc. */
  readonly rankingLoading: boolean
}

const NOTHING: readonly EventRow[] = []

/** `revelat` és el pla que puja a dalt, que pot no ser entre els que porta la paret. */
export function useHome(revelat?: string): Home {
  const userId = useUserId()
  const horizon = horizonIso()

  const profile = useQuery({
    queryKey: profileKeys.of(userId),
    queryFn: () => fetchProfile(userId),
  })
  const upcoming = useQuery({
    queryKey: homeKeys.upcoming(horizon),
    queryFn: () => fetchUpcoming(horizon),
    // La clau canvia a cada hora en punt, i la paret no s'ha de buidar mentre torna.
    placeholderData: keepPreviousData,
  })
  const previous = useQuery({
    queryKey: homeKeys.previous(horizon),
    queryFn: () => fetchPrevious(horizon),
    placeholderData: keepPreviousData,
  })

  // Tot a la pantalla alhora, perquè les places lliures siguin correctes també
  // per a les files de la llista, i no només per a l'heroi.
  const view = useAvailability([upcoming, previous])

  const eventIds = [...(upcoming.data ?? NOTHING), ...(previous.data ?? NOTHING)].map((e) => e.id)
  if (revelat !== undefined && !eventIds.includes(revelat)) eventIds.push(revelat)
  const desde = dayStartIso(new Date())
  const summaries = useQuery({
    queryKey: homeKeys.summaries(eventIds, desde),
    queryFn: () => fetchSummaries(eventIds, desde),
    enabled: upcoming.isSuccess && previous.isSuccess,
    // Un esdeveniment nou al calendari canvia la clau; sense això les
    // assistències tornaven a ser un forat i el botó, un esquelet, a mig mirar-lo.
    placeholderData: keepPreviousData,
  })

  // La franja de resum mostra la classificació de tot el curs, que és la primera
  // fila de període. La mateixa clau de consulta que el valor per defecte de la
  // pantalla de rànquing, així que obrir aquella pestanya és immediat i no
  // costa res.
  const periods = usePeriods()
  const period = defaultPeriod(periods.data)
  const bounds = periodBounds(period)
  const ranking = useQuery({
    queryKey: rankingKeys.individual(bounds),
    queryFn: () => fetchRanking(bounds),
    enabled: periods.isSuccess,
  })
  const schools = useQuery({
    queryKey: rankingKeys.schools(bounds),
    queryFn: () => fetchSchools(bounds),
    enabled: periods.isSuccess,
  })

  // Cadascuna amb el seu rellotge: que les assistències o el rànquing no
  // arribin no pot tenir el botó o el bloc en espera per sempre, i tampoc no
  // és un error de tota la pantalla.
  const answers = useAvailability(summaries)
  const standing = useAvailability([periods, ranking, schools])

  const events = upcoming.data ?? NOTHING

  // Una reunió no competeix amb una festa pel hero. El hero és la decisió de
  // la nit —hi vaig o no— i una reunió de tres persones un dimarts a les 18:30
  // hi ocuparia el lloc de la festa del divendres. Va a «Què més ve», que és
  // on el disseny la posa, amb el seu xip i sense la portada.
  //
  // Si NOMÉS hi ha reunions, la primera sí que és el hero: val més el que ve
  // que la pantalla buida de «res, de moment».
  const hero = events.find((e) => e.tipo !== 'reunio') ?? events[0] ?? null

  return {
    profile: profile.data ?? null,
    hero,
    rest: events.filter((e) => e.id !== hero?.id),
    previous: previous.data?.[0] ?? null,
    summaries: summaries.data ?? [],
    me: ranking.data?.find((r) => r.user_id === userId) ?? null,
    total: ranking.data?.length ?? 0,
    schools: schools.data ?? [],
    period,
    // Els esdeveniments són la pantalla. El rànquing i els recomptes de respostes
    // s'omplen al darrere, en lloc de mantenir tota la pàgina en un spinner.
    //
    // Via `useAvailability` i no `isPending`/`isError`: sense xarxa les dues
    // consultes es pausen en lloc de fallar, i l'esquelet de l'heroi es quedava
    // a la pantalla mentre no hi havia senyal.
    isPending: view.loading,
    isError: view.unavailable,
    messageKey: view.messageKey,
    refetch: view.retry,
    answersLoading: answers.loading,
    answersUnavailable: answers.unavailable,
    retryAnswers: answers.retry,
    rankingLoading: standing.loading,
  }
}

/**
 * Saying yes, from any of the three places that has the button.
 *
 * Through set_attendance(), because the row may not exist yet or may say
 * 'potser' and PostgREST's own upsert cannot express that with the privileges
 * the client has. RLS allows exactly si/potser/no, so there is no way for this
 * path to mark somebody as having attended.
 *
 * OPTIMISTA, I EL SERVIDOR TÉ L'ÚLTIMA PARAULA. En prémer, el resum de
 * l'esdeveniment ja diu la resposta demanada —la meva resposta, el
 * recompte i la meva cara— i el botó canvia a l'instant: abans tornava a
 * «M'hi apunto» el temps d'una recàrrega, i amb 4G lent la gent el tornava a
 * prémer. En acabar, diu el que ha tornat la crida —llista d'espera,
 * «sol·licitat»—, que pot no ser el que s'esperava, i la recàrrega només
 * confirma, sense fer esperar el botó. Si falla, tot torna a com estava.
 *
 * L'Inici i la fitxa de la festa mantenen la resposta anterior mentre
 * s'envia la petició. La plaça pot haver-se ocupat en una altra sessió.
 *
 * SENSE XARXA NO ÉS OPTIMISTA. La mutació queda en pausa i no ha sortit res:
 * dir «Ets dins» seria mentir. Es queda el botó ocupat amb la línia del
 * `AnswerNote`, que ja diu que s'enviarà sola quan torni la xarxa.
 */
export interface AnswerVars {
  readonly eventId: string
  readonly estado: Answer
  /** Les places poden canviar a la vegada que la resposta viatja al servidor. */
  readonly optimistic?: boolean
  /** El nom del pla, per dir quina ha fallat des d'una altra pantalla. */
  readonly titol?: string
}

export interface Fallada {
  readonly id: number
  readonly eventId: string
  readonly titol: string
  readonly error: Error
}

const clauDe = (userId: string) => ['answer', userId] as const

interface Intent {
  readonly id: number
  readonly vars: AnswerVars | undefined
  readonly status: string
  readonly isPaused: boolean
  readonly error: Error | null
}

/** Les respostes d'aquesta sessió, de la més vella a la més nova. Viuen a la cau i no a la
 *  pantalla, i per això hi són també després de canviar-ne. */
function useIntents(userId: string): readonly Intent[] {
  return useMutationState({
    filters: { mutationKey: clauDe(userId), exact: true },
    select: (m): Intent => ({
      id: m.mutationId,
      vars: m.state.variables as AnswerVars | undefined,
      status: m.state.status,
      isPaused: m.state.isPaused,
      error: m.state.error,
    }),
  })
}

/** La darrera de cada pla, si ha fallat. */
export function useFallades(): readonly Fallada[] {
  const darreres = new Map<string, Intent>()
  for (const i of useIntents(useUserId())) if (i.vars) darreres.set(i.vars.eventId, i)
  return [...darreres.values()].flatMap(({ id, vars, error, status }) =>
    status === 'error' && error !== null && vars !== undefined
      ? [{ id, eventId: vars.eventId, titol: vars.titol ?? '', error }]
      : [],
  )
}

export function oblidaFallada(client: QueryClient, id: number): void {
  const cache = client.getMutationCache()
  const mutation = cache.getAll().find((m) => m.mutationId === id)
  if (mutation?.state.status === 'error') cache.remove(mutation)
}

/** El resum d'abans de l'esdeveniment, per consulta; només aquest, que és el que es desfà. */
type Snapshot = readonly {
  readonly key: QueryKey
  readonly previous: EventSummary | undefined
}[]

const SUMMARIES: QueryKey = homeKeys.summariesFor([])

function concerning(client: QueryClient, eventId: string) {
  return client
    .getQueryCache()
    .findAll({ queryKey: SUMMARIES })
    .filter((q) => q.queryKey.slice(2).includes(eventId))
}

export function useAnswer(eventId?: string) {
  const client = useQueryClient()
  const userId = useUserId()

  const show = (eventId: string, estado: AttendanceState) => {
    const avatar = client.getQueryData<MyProfile>(profileKeys.of(userId))?.avatar_url ?? null
    for (const q of concerning(client, eventId)) {
      client.setQueryData<EventSummary[]>(q.queryKey, (summaries) =>
        summaries === undefined
          ? summaries
          : withMyAnswer(summaries, eventId, userId, estado, new Date(), avatar),
      )
    }
  }

  const mutationKey = clauDe(userId)
  const pending = (id: string | undefined) => ({
    mutationKey,
    exact: true,
    status: 'pending' as const,
    predicate: (mutation: { state: { variables: unknown } }) =>
      id === undefined || (mutation.state.variables as AnswerVars | undefined)?.eventId === id,
  })
  const sharedPending = useIsMutating(pending(eventId)) > 0
  const darrer = useIntents(userId).findLast((i) => i.vars?.eventId === eventId)
  const answer = useMutation({
    mutationKey,
    // Una fallada s'ha de poder dir encara que es trigui a tornar a mirar l'app.
    gcTime: Infinity,
    // Una a una, de totes les pantalles: una resposta vella que arribés
    // després d'una de nova la sobreescriuria al servidor. Una sola cua i no
    // una per esdeveniment perquè `scope` és estàtic i la clau depèn de la
    // crida; dir «sí» a dos esdeveniments alhora no és un cas que valgui més.
    scope: { id: 'answer' },
    mutationFn: ({ eventId, estado }: AnswerVars) => setAnswer(eventId, estado),
    onMutate: async ({
      eventId,
      estado,
      optimistic = true,
    }): Promise<{ readonly before: Snapshot }> => {
      if (!optimistic || !onlineManager.isOnline()) return { before: [] }
      // Una recàrrega que ja volava portaria l'estat d'abans i el pintaria a
      // sobre del que acabem de posar.
      await client.cancelQueries({ queryKey: SUMMARIES })
      const before = concerning(client, eventId).map((q) => ({
        key: q.queryKey,
        previous: client
          .getQueryData<EventSummary[]>(q.queryKey)
          ?.find((s) => s.event_id === eventId),
      }))
      show(eventId, estado)
      return { before }
    },
    onError: (_err, { eventId }, context) => {
      for (const { key, previous } of context?.before ?? []) {
        client.setQueryData<EventSummary[]>(key, (summaries) =>
          summaries === undefined ? summaries : restoreEvent(summaries, eventId, previous),
        )
      }
    },
    onSuccess: async (result, { eventId }) => {
      await client.cancelQueries({ queryKey: SUMMARIES })
      show(eventId, result.estado)
      void client.invalidateQueries({ queryKey: eventKeys.revealed() })
    },
    onSettled: (_data, _err, { eventId }) => {
      void client.invalidateQueries({ queryKey: SUMMARIES })
      void client.invalidateQueries({ queryKey: eventKeys.waitlist(eventId) })
      // Un «no» esborra les dades de viatger a la base (migració 90), i el
      // bloc de la fitxa diria que hi són fins que caduqués la cau.
      void client.invalidateQueries({ queryKey: viatgerKeys.totes(eventId) })
    },
  })
  return {
    ...answer,
    isPending: sharedPending,
    /** La que hi ha a l'aire, sigui quina sigui la pantalla d'on va sortir. */
    enviant: darrer?.status === 'pending' ? (darrer.vars?.estado ?? null) : null,
    isPaused: darrer?.status === 'pending' && darrer.isPaused,
    error: darrer?.status === 'error' ? darrer.error : null,
    falladaId: darrer?.status === 'error' ? darrer.id : null,
    mutate: (...args: Parameters<typeof answer.mutate>) => {
      // La caché canvia de manera síncrona, abans que React pugui desactivar cap
      // dels dos botons.
      if (client.isMutating(pending(args[0].eventId)) === 0) answer.mutate(...args)
    },
  }
}
