import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { HomeScreen } from '@/features/home/HomeScreen'
import type * as SupabaseModule from '@/lib/supabase'
import type * as HomeHooks from '@/features/home/useHome'
import { CallToAction } from '@/features/home/CallToAction'
import { type AnswerResult, fetchSummaries, homeKeys, setAnswer } from '@/features/home/api'
import type * as HomeApi from '@/features/home/api'
import { dayStartIso, emptySummary } from '@/features/home/summary'
import { accessOf } from '@/features/session/access'
import { UserIdContext } from '@/features/session/context'
import type { EventRow } from '@/lib/schema'

import { EventScreen } from './EventScreen'
import { fetchEvent } from './api'
import type * as EventApi from './api'
import type * as MeetingApi from './meetingApi'

/**
 * The pilot moves the invitation to respond while preserving access, reveal
 * and check-in behavior and leaving the verdict to the attendance request.
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('@/features/home/api', async (original) => ({
  ...(await original<typeof HomeApi>()),
  fetchSummaries: vi.fn(),
  setAnswer: vi.fn(),
}))
vi.mock('./api', async (original) => ({
  ...(await original<typeof EventApi>()),
  fetchEvent: vi.fn(),
  fetchWaitlist: () => Promise.resolve({ posicio: 3, total: 3 }),
  fetchInterest: () => Promise.resolve({ vol: false, quants: 0 }),
}))
vi.mock('./meetingApi', async (original) => ({
  ...(await original<typeof MeetingApi>()),
  fetchRoster: () => Promise.resolve([]),
}))
vi.mock('@/features/session/useMyProfile', () => ({ useAccess: () => ACTIVE }))
vi.mock('@/features/profile/StreakLine', () => ({ StreakLine: () => null }))
vi.mock('@/features/gimcana/GimcanaLink', () => ({ GimcanaLink: () => null }))
vi.mock('./ViatgerBlock', () => ({ ViatgerBlock: () => null }))
vi.mock('@/features/checkin/CheckinBlock', () => ({
  CheckinBlock: ({ onDone }: { readonly onDone: () => void }) => (
    <button id="soc-aqui" type="button" onClick={onDone}>
      checkin.here
    </button>
  ),
}))

vi.mock('@/features/home/useHome', async (original) => {
  const actual = await original<typeof HomeHooks>()
  return {
    ...actual,
    useHome: () => ({
      profile: { estat: 'actiu', nombre: 'Soci Alfa' },
      hero: EVENT,
      previous: null,
      rest: [],
      summaries: [emptySummary(EVENT.id)],
      schools: [],
    }),
  }
})
vi.mock('@/features/profile/useComeback', () => ({ useComeback: () => ({ loading: false }) }))
const revealedRpc = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase', async (original) => ({
  ...(await original<typeof SupabaseModule>()),
  supabase: {
    rpc: revealedRpc,
    from: () => ({
      select: () => ({
        in: () => ({
          order: () => Promise.resolve({ data: [EVENT], error: null }),
        }),
      }),
    }),
  },
}))

const ACTIVE = accessOf({ estat: 'actiu' })
const scrollIntoView = vi.fn()
const EVENT: EventRow = {
  id: 'event-alfa',
  titulo: 'Festa Alfa',
  tipo: 'fiesta',
  starts_at: '2099-01-01T22:00:00Z',
  ends_at: null,
  plazas: 20,
  precio_cents: 500,
  puntos: 10,
  ubicacion: 'Sala Inventada',
  descripcion: 'Descripció de prova',
  transport_info: null,
  teaser: null,
  reveal_at: null,
  revelat: true,
  cal_confirmacio: false,
  te_cotxes: false,
  published: true,
  created_by: null,
  created_at: null,
  cover_url: null,
  abast: 'comi',
  tancada_at: null,
  acta: null,
  a_la_uni: false,
  minuts_memoria: 0,
  hores_verificat_at: null,
  hores_verificat_per: null,
}

function renderScreen({ home = false, hash = '' } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <UserIdContext.Provider value="membre-alfa">
        <MemoryRouter initialEntries={[`/esdeveniment/${EVENT.id}${hash}`]}>
          <Routes>
            <Route path="/esdeveniment/:id" element={home ? <HomeDecision /> : <EventScreen />} />
          </Routes>
        </MemoryRouter>
      </UserIdContext.Provider>
    </QueryClientProvider>,
  )
}

function HomeDecision() {
  const desde = dayStartIso(new Date())
  const summaries = useQuery({
    queryKey: homeKeys.summaries([EVENT.id], desde),
    queryFn: () => fetchSummaries([EVENT.id], desde),
  })
  return (
    <CallToAction
      event={EVENT}
      summaries={summaries.data ?? []}
      access={ACTIVE}
      answers={summaries.isPending ? 'waiting' : 'known'}
      onRetry={() => void summaries.refetch()}
    />
  )
}

beforeEach(() => {
  vi.mocked(setAnswer).mockReset()
  vi.mocked(fetchEvent).mockResolvedValue(EVENT)
  vi.mocked(fetchSummaries).mockResolvedValue([emptySummary(EVENT.id)])
  scrollIntoView.mockClear()
  HTMLElement.prototype.scrollIntoView = scrollIntoView
})

describe('la resposta a la fitxa', () => {
  it('mostra lloc, preu, places i avís abans de respondre, i el calendari després', async () => {
    renderScreen()
    const yes = await screen.findByRole('button', { name: 'actions.yes' })
    for (const before of [
      screen.getByText('Sala Inventada'),
      screen.getByText(/5\s*€/),
      screen.getByText('home.places.left'),
      screen.getByText('event.ask.yesWarning'),
    ]) {
      expect(before.compareDocumentPosition(yes)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    }
    for (const after of [
      screen.getByRole('button', { name: 'event.calendar.add' }),
      screen.getByText('Descripció de prova'),
    ]) {
      expect(yes.compareDocumentPosition(after)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    }
    expect(yes).toHaveAttribute('aria-pressed', 'false')
  })

  it('prioritza l’àncora de fitxatge mantenint la resposta fins que es fitxa', async () => {
    vi.mocked(fetchEvent).mockResolvedValue({
      ...EVENT,
      starts_at: new Date(Date.now() + 30 * 60_000).toISOString(),
    })
    renderScreen({ hash: '#soc-aqui' })
    const yes = await screen.findByRole('button', { name: 'actions.yes' })
    const checkin = screen.getByRole('button', { name: 'checkin.here' })
    expect(checkin.compareDocumentPosition(yes)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center' })
    fireEvent.click(checkin)
    expect(screen.queryByRole('button', { name: 'actions.yes' })).not.toBeInTheDocument()
    expect(checkin).toBeInTheDocument()
  })

  it('amaga els detalls i la foto fins a la revelació', async () => {
    vi.mocked(fetchEvent).mockResolvedValue({
      ...EVENT,
      titulo: null,
      revelat: false,
      cover_url: 'portada-reservada.webp',
      teaser: 'Pista reservada',
      transport_info: 'Transport reservat',
    })
    const { container } = renderScreen()
    await screen.findByRole('heading', { name: '? ? ?' })
    expect(screen.queryByRole('button', { name: 'actions.share' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'actions.yes' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'event.calendar.add' })).not.toBeInTheDocument()
    expect(
      screen.queryByText(/Sala Inventada|Descripció de prova|reservad/i),
    ).not.toBeInTheDocument()
    expect(container.querySelector('img')).toBeNull()
  })

  it('conserva l’acta, els punts i les dues opcions mentre la reunió és oberta', async () => {
    vi.mocked(fetchEvent).mockResolvedValue({ ...EVENT, tipo: 'reunio', acta: 'Acta de prova' })
    renderScreen()
    expect(await screen.findByRole('button', { name: 'meeting.yes' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'meeting.no' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'actions.maybe' })).not.toBeInTheDocument()
    expect(screen.getByText('Acta de prova')).toBeInTheDocument()
    expect(screen.getByText('meeting.points')).toBeInTheDocument()
  })
})

describe('una plaça pendent del servidor', () => {
  it.each([
    { home: true, action: 'home.cta.join' },
    { home: false, action: 'actions.yes' },
  ])(
    'manté $action pendent i reflecteix la llista d’espera del servidor',
    async ({ home, action }) => {
      let finish!: (result: AnswerResult) => void
      const call = new Promise<AnswerResult>((resolve) => {
        finish = resolve
      })
      vi.mocked(setAnswer).mockReturnValue(call)
      renderScreen({ home })
      const yes = await screen.findByRole('button', { name: action })
      fireEvent.click(yes)
      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: home ? 'state.updating' : action }),
        ).toBeDisabled()
      })
      fireEvent.click(screen.getByRole('button', { name: home ? 'state.updating' : action }))
      expect(setAnswer).toHaveBeenCalledExactlyOnceWith(EVENT.id, 'si')
      expect(screen.queryByText('home.cta.going')).not.toBeInTheDocument()
      expect(screen.queryByText('event.said.yes')).not.toBeInTheDocument()
      expect(screen.queryByText('event.queue.position')).not.toBeInTheDocument()

      vi.mocked(fetchSummaries).mockResolvedValue([{ ...emptySummary(EVENT.id), mine: 'espera' }])
      finish({ estado: 'espera', ple: true, posicio: 3 })
      expect(await screen.findByText('event.queue.position')).toBeInTheDocument()
    },
  )
})

it('Inici ofereix una sola inscripció si coincideixen la revelació i el destacat', async () => {
  revealedRpc.mockImplementation(
    (name: string) =>
      Promise.resolve({
        data: name === 'my_revealed_interests' ? [EVENT.id] : null,
        error: null,
      }) as never,
  )
  vi.mocked(setAnswer).mockImplementation(
    () =>
      new Promise(() => {
        // Hold the first request open until we have counted the attempts.
      }),
  )
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <UserIdContext.Provider value="membre-alfa">
        <MemoryRouter>
          <HomeScreen />
        </MemoryRouter>
      </UserIdContext.Provider>
    </QueryClientProvider>,
  )
  await screen.findByText('event.revealed.now')
  expect(screen.getAllByText('Festa Alfa')).toHaveLength(1)
  const buttons = screen.getAllByRole('button', { name: 'home.cta.join' })
  expect(buttons).toHaveLength(1)
  fireEvent.click(buttons[0]!)
  fireEvent.click(buttons[0]!)
  await waitFor(() => expect(setAnswer).toHaveBeenCalledExactlyOnceWith(EVENT.id, 'si'))
})

it.each([false, true])(
  'conserva la plaça confirmada en una festa plena (aprovació=%s)',
  async (cal_confirmacio) => {
    vi.mocked(fetchEvent).mockResolvedValue({ ...EVENT, plazas: 1, cal_confirmacio })
    vi.mocked(fetchSummaries).mockResolvedValue([
      { ...emptySummary(EVENT.id), mine: 'si', going: 1 },
    ])
    renderScreen()
    const yes = await screen.findByRole('button', { name: 'actions.yes', pressed: true })
    expect(screen.getByText('event.said.yes')).toBeVisible()
    expect(screen.queryByText('event.ask.full')).toBeNull()
    expect(screen.queryByText('event.ask.request')).toBeNull()
    fireEvent.click(yes)
    expect(setAnswer).not.toHaveBeenCalled()
  },
)
