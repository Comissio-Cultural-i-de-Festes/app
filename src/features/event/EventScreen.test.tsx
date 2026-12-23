import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { HomeScreen } from '@/features/home/HomeScreen'
import type * as SupabaseModule from '@/lib/supabase'
import type * as HomeHooks from '@/features/home/useHome'
import { type AnswerResult, fetchSummaries, setAnswer } from '@/features/home/api'
import type * as HomeApi from '@/features/home/api'
import { emptySummary } from '@/features/home/summary'
import { accessOf } from '@/features/session/access'
import { UserIdContext } from '@/features/session/context'
import type { EventRow } from '@/lib/schema'

import { EventScreen } from './EventScreen'
import { fetchEvent } from './api'
import type * as EventApi from './api'
import type * as MeetingApi from './meetingApi'
import type * as ViatgerApi from './viatgerApi'

/**
 * El que la fitxa i la paret comparteixen: les tires. S'arrenquen quan el servidor
 * ho diu i no abans, i el que se celebra és un sí d'aquesta crida.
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
  fetchWaitlist: () => Promise.resolve({ posicio: 3, total: 3, meToca: false }),
  fetchInterest: () => Promise.resolve({ vol: false, quants: 0 }),
}))
vi.mock('./meetingApi', async (original) => ({
  ...(await original<typeof MeetingApi>()),
  fetchRoster: () => Promise.resolve([]),
}))
const demanaViatger = vi.hoisted(() => vi.fn(() => Promise.resolve(false)))
vi.mock('./viatgerApi', async (original) => ({
  ...(await original<typeof ViatgerApi>()),
  fetchDemanaViatger: demanaViatger,
  fetchMevaMarca: () => Promise.resolve({ updated_at: '2098-01-01T00:00:00Z' }),
}))
vi.mock('@/features/session/useMyProfile', () => ({
  useAccess: () => ACTIVE,
  useMyProfile: () => ({ data: null }),
  isJunta: () => false,
}))
vi.mock('@/features/gimcana/GimcanaLink', () => ({ GimcanaLink: () => <p>gimcana</p> }))
vi.mock('./ViatgerBlock', () => ({
  ViatgerBlock: ({ lloc }: { readonly lloc?: string }) => <p>{`viatger-${lloc ?? 'tot'}`}</p>,
}))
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
      rest: RESTA,
      summaries: [EVENT, ...RESTA].map((e) => emptySummary(e.id)),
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
          order: () => Promise.resolve({ data: REVELATS, error: null }),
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

/** Els altres plans de la paret falsa. */
const RESTA: EventRow[] = []
/** El que torna `events_public` per als plans revelats. */
const REVELATS: EventRow[] = [EVENT]

function renderScreen({ home = false, hash = '' } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <UserIdContext.Provider value="membre-alfa">
        <MemoryRouter initialEntries={[home ? '/' : `/esdeveniment/${EVENT.id}${hash}`]}>
          <Routes>
            <Route path="/" element={<HomeScreen />} />
            <Route path="/esdeveniment/:id" element={<EventScreen />} />
          </Routes>
        </MemoryRouter>
      </UserIdContext.Provider>
    </QueryClientProvider>,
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
    const yes = await screen.findByRole('button', { name: /actions\.yes/ })
    // El que passa si l'arrenques es diu a la mateixa tira, abans de tocar-la.
    expect(yes).toHaveTextContent('tires.pista.si')
    for (const before of [
      screen.getByText('Sala Inventada'),
      screen.getByText(/5\s*€/),
      screen.getByText(/event\.left/),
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
    const yes = await screen.findByRole('button', { name: /actions\.yes/ })
    const checkin = screen.getByRole('button', { name: 'checkin.here' })
    expect(checkin.compareDocumentPosition(yes)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center' })
    fireEvent.click(checkin)
    expect(screen.queryByRole('button', { name: /actions\.yes/ })).not.toBeInTheDocument()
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
      reveal_at: '2098-12-01T18:00:00Z',
    })
    const { container } = renderScreen()
    await screen.findByRole('heading', { name: 'paret.covered' })
    expect(screen.getByText('Pista reservada')).toBeInTheDocument()
    expect(screen.getByText('event.teaser.willBeKnown')).toBeInTheDocument()
    expect(screen.getByText('paret.uncovers')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'event.send' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /actions\.yes/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'event.calendar.add' })).not.toBeInTheDocument()
    expect(
      screen.queryByText(/Sala Inventada|Descripció de prova|Transport reservat/i),
    ).not.toBeInTheDocument()
    expect(container.querySelector('img')).toBeNull()
  })

  it('una reunió tapada diu quan se’n sabrà el tema i no ofereix contestar', async () => {
    vi.mocked(fetchEvent).mockResolvedValue({
      ...EVENT,
      tipo: 'reunio',
      titulo: null,
      revelat: false,
      reveal_at: '2098-12-01T18:00:00Z',
    })
    renderScreen()
    await screen.findByRole('heading', { name: 'eventType.reunio' })
    expect(screen.getByText('meeting.later')).toBeInTheDocument()
    expect(screen.queryByText('event.teaser.lead')).not.toBeInTheDocument()
    expect(screen.queryByText('meeting.actaEmpty')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /meeting\.yes/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'meeting.no' })).not.toBeInTheDocument()
  })

  it('conserva l’acta, els punts i les dues opcions mentre la reunió és oberta', async () => {
    vi.mocked(fetchEvent).mockResolvedValue({ ...EVENT, tipo: 'reunio', acta: 'Acta de prova' })
    renderScreen()
    expect(await screen.findByRole('button', { name: /meeting\.yes/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'meeting.no' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'actions.maybe' })).not.toBeInTheDocument()
    expect(screen.getByText('Acta de prova')).toBeInTheDocument()
    expect(screen.getAllByText('meeting.points').length).toBeGreaterThan(0)
  })
})

it('una reunió acabada i encara oberta ja no es pot contestar', async () => {
  vi.mocked(fetchEvent).mockResolvedValue({
    ...EVENT,
    tipo: 'reunio',
    starts_at: '2020-01-01T18:00:00Z',
    ends_at: '2020-01-01T20:00:00Z',
    acta: 'Acta de prova',
  })
  renderScreen()
  expect(await screen.findByText('Acta de prova')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /meeting\.(yes|no)/ })).not.toBeInTheDocument()
})

describe('una resposta pendent del servidor', () => {
  it.each([{ home: true }, { home: false }])(
    'la tira penja i no diu res fins que contesta (paret: $home)',
    async ({ home }) => {
      let finish!: (result: AnswerResult) => void
      vi.mocked(setAnswer).mockReturnValue(
        new Promise<AnswerResult>((resolve) => {
          finish = resolve
        }),
      )
      renderScreen({ home })
      const yes = await screen.findByRole('button', { name: /actions\.yes/ })
      fireEvent.click(yes)
      await waitFor(() => {
        expect(yes).toHaveAttribute('data-pendent')
      })
      expect(yes).toHaveAttribute('aria-disabled', 'true')
      fireEvent.click(yes)
      expect(setAnswer).toHaveBeenCalledExactlyOnceWith(EVENT.id, 'si')
      expect(yes).toHaveAttribute('aria-pressed', 'false')
      expect(screen.queryByText('tires.feta.si')).not.toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

      // El servidor no diu que sí: hi ha cua. Ni resguard ni «ets dins».
      if (!home) {
        vi.mocked(fetchSummaries).mockResolvedValue([{ ...emptySummary(EVENT.id), mine: 'espera' }])
      }
      finish({ estado: 'espera', ple: true, posicio: 3 })
      expect(await screen.findByText('tires.dit.cua')).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      if (!home) expect(await screen.findByText('tires.feta.cua')).toBeInTheDocument()
    },
  )

  it('un sí del servidor porta el resguard, i un no no', async () => {
    vi.mocked(setAnswer).mockResolvedValue({ estado: 'si', ple: false, posicio: null })
    vi.mocked(fetchSummaries).mockResolvedValue([
      { ...emptySummary(EVENT.id), mine: 'si', going: 1 },
    ])
    vi.mocked(fetchSummaries).mockResolvedValueOnce([emptySummary(EVENT.id)])
    renderScreen()
    fireEvent.click(await screen.findByRole('button', { name: /actions\.yes/ }))
    expect(await screen.findByRole('dialog', { name: 'resguard.title' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'resguard.back' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    vi.mocked(setAnswer).mockResolvedValue({ estado: 'no', ple: false, posicio: null })
    fireEvent.click(screen.getByRole('button', { name: /actions\.no/ }))
    expect(await screen.findByText('tires.dit.no')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('si falla, la tira torna al seu lloc i ho diu', async () => {
    vi.mocked(setAnswer).mockRejectedValue(new Error('Failed to fetch'))
    renderScreen()
    const yes = await screen.findByRole('button', { name: /actions\.yes/ })
    fireEvent.click(yes)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(yes).not.toHaveAttribute('data-pendent')
    expect(yes).not.toHaveAttribute('aria-disabled')
    expect(yes).toHaveAttribute('aria-pressed', 'false')
  })

  it('una reunió tampoc no es dona per contestada abans d’hora', async () => {
    vi.mocked(fetchEvent).mockResolvedValue({ ...EVENT, tipo: 'reunio' })
    vi.mocked(setAnswer).mockReturnValue(new Promise(() => undefined))
    renderScreen()
    const yes = await screen.findByRole('button', { name: /meeting\.yes/ })
    fireEvent.click(yes)
    await waitFor(() => {
      expect(yes).toHaveAttribute('data-pendent')
    })
    expect(yes).toHaveAttribute('aria-pressed', 'false')
  })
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
        // Es deixa la primera petició oberta fins que hem comptat els intents.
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
  expect(screen.getAllByRole('heading', { name: 'Festa Alfa' })).toHaveLength(1)
  const buttons = screen.getAllByRole('button', { name: /actions\.yes/ })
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
    const yes = await screen.findByRole('button', { name: /actions\.yes/, pressed: true })
    expect(screen.getByText('tires.feta.si')).toBeVisible()
    // El que es pot fer després ho diu la tira, i la fitxa no ho repeteix.
    expect(screen.queryByText('event.said.yesSub')).not.toBeInTheDocument()
    expect(screen.queryByText('tires.cua')).toBeNull()
    expect(screen.queryByText('tires.demana')).toBeNull()
    fireEvent.click(yes)
    expect(setAnswer).not.toHaveBeenCalled()
  },
)

describe('una resposta que et fa perdre alguna cosa', () => {
  const amb = (plazas: number) => {
    vi.mocked(fetchEvent).mockResolvedValue({ ...EVENT, plazas })
    vi.mocked(fetchSummaries).mockResolvedValue([
      { ...emptySummary(EVENT.id), mine: 'si', going: 1 },
    ])
    vi.mocked(setAnswer).mockResolvedValue({ estado: 'no', ple: true, posicio: null })
    renderScreen()
    return screen.findByRole('button', { name: /actions\.yes/, pressed: true })
  }
  const no = () => screen.getByRole('button', { name: /actions\.no/ })

  it('la plaça d’un pla ple es demana abans, i es pot dir que no', async () => {
    await amb(1)
    fireEvent.click(no())
    expect(screen.getByText(/tires\.perd\.placa/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'actions.cancel' }))
    expect(screen.queryByText(/tires\.perd\.placa/)).not.toBeInTheDocument()
    expect(setAnswer).not.toHaveBeenCalled()

    fireEvent.click(no())
    fireEvent.click(screen.getByRole('button', { name: 'tires.perd.cta' }))
    await waitFor(() => {
      expect(setAnswer).toHaveBeenCalledExactlyOnceWith(EVENT.id, 'no')
    })
  })

  it('les dades de viatger també, encara que hi hagi lloc', async () => {
    demanaViatger.mockResolvedValueOnce(true)
    await amb(20)
    await waitFor(() => {
      expect(demanaViatger).toHaveBeenCalled()
    })
    fireEvent.click(no())
    expect(await screen.findByText(/tires\.perd\.(dades|potserDades)/)).toBeInTheDocument()
    expect(setAnswer).not.toHaveBeenCalled()
  })
})

it('si la revelació arriba amb la resposta a l’aire, el resguard és del pla tocat', async () => {
  const altre = { ...EVENT, id: 'event-bravo', titulo: 'Festa Bravo' }
  let revela!: () => void
  revealedRpc.mockImplementation((name: string) =>
    name === 'my_revealed_interests'
      ? new Promise((resolve) => {
          revela = () => {
            resolve({ data: [altre.id], error: null })
          }
        })
      : (Promise.resolve({ data: null, error: null }) as never),
  )
  REVELATS.splice(0, REVELATS.length, altre)
  let respon!: (r: AnswerResult) => void
  vi.mocked(setAnswer).mockReturnValue(
    new Promise((resolve) => {
      respon = resolve
    }),
  )
  renderScreen({ home: true })
  fireEvent.click(await screen.findByRole('button', { name: /actions\.yes/ }))
  await waitFor(() => {
    expect(setAnswer).toHaveBeenCalledExactlyOnceWith(EVENT.id, 'si')
  })
  revela()
  expect(await screen.findByText('Festa Bravo')).toBeInTheDocument()
  respon({ estado: 'si', ple: false, posicio: null })
  const resguard = await screen.findByRole('dialog', { name: 'resguard.title' })
  expect(resguard).toHaveTextContent('Festa Alfa')
  expect(resguard).not.toHaveTextContent('Festa Bravo')
  REVELATS.splice(0, REVELATS.length, EVENT)
})

it('mentre no arriba el resum del pla de dalt, ni places ni respostes', async () => {
  const altre = { ...EVENT, id: 'event-bravo', titulo: 'Festa Bravo' }
  revealedRpc.mockImplementation(
    (name: string) =>
      Promise.resolve({
        data: name === 'my_revealed_interests' ? [altre.id] : null,
        error: null,
      }) as never,
  )
  REVELATS.splice(0, REVELATS.length, altre)
  renderScreen({ home: true })
  // La paret falsa només té el resum de l'altre pla.
  await screen.findByRole('heading', { level: 2, name: /Festa Bravo/ })
  expect(screen.queryByRole('button', { name: /actions\.yes/ })).not.toBeInTheDocument()
  expect(screen.queryByText(/home\.places\.left/)).not.toBeInTheDocument()
  REVELATS.splice(0, REVELATS.length, EVENT)
})

it('tocar un pla acabat de revelar el contesta, encara que la llista el dugui tapat', async () => {
  const altre = { ...EVENT, id: 'event-bravo', titulo: 'Festa Bravo' }
  revealedRpc.mockImplementation(
    (name: string) =>
      Promise.resolve({
        data: name === 'my_revealed_interests' ? [altre.id] : null,
        error: null,
      }) as never,
  )
  REVELATS.splice(0, REVELATS.length, altre)
  RESTA.push({ ...altre, titulo: null, revelat: false })
  vi.mocked(setAnswer).mockReturnValue(new Promise(() => undefined))
  renderScreen({ home: true })
  await screen.findByRole('heading', { level: 2, name: /Festa Bravo/ })
  const yes = await screen.findByRole('button', { name: /actions\.yes/ })
  fireEvent.pointerDown(yes)
  fireEvent.click(yes)
  await waitFor(() => {
    expect(setAnswer).toHaveBeenCalledExactlyOnceWith(altre.id, 'si')
  })
  expect(screen.getByRole('heading', { level: 2, name: /Festa Bravo/ })).toBeInTheDocument()
  RESTA.length = 0
  REVELATS.splice(0, REVELATS.length, EVENT)
})

it('les dades de viatger que falten van just sota els fets, i la resta on era', async () => {
  renderScreen()
  const dalt = await screen.findByText('viatger-dalt')
  const baix = screen.getByText('viatger-baix')
  const descripcio = screen.getByText('Descripció de prova')
  expect(screen.getByText('Sala Inventada').compareDocumentPosition(dalt)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  )
  expect(dalt.compareDocumentPosition(descripcio)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  expect(descripcio.compareDocumentPosition(baix)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
})

it('la gimcana va sota el cartell i els fets, abans del calendari', async () => {
  renderScreen()
  const gimcana = await screen.findByText('gimcana')
  expect(screen.getByText('Sala Inventada').compareDocumentPosition(gimcana)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  )
  expect(
    gimcana.compareDocumentPosition(screen.getByRole('button', { name: 'event.calendar.add' })),
  ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  expect(screen.getAllByText('gimcana')).toHaveLength(1)
})
