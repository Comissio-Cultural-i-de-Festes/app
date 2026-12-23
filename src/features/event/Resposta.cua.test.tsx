import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { HomeScreen } from '@/features/home/HomeScreen'
import { fetchSummaries, setAnswer } from '@/features/home/api'
import type * as HomeApi from '@/features/home/api'
import { type EventSummary, emptySummary } from '@/features/home/summary'
import type * as HomeHooks from '@/features/home/useHome'
import { accessOf } from '@/features/session/access'
import { UserIdContext } from '@/features/session/context'
import type { EventRow } from '@/lib/schema'

import { EventScreen } from './EventScreen'
import { fetchEvent, fetchWaitlist } from './api'
import type * as EventApi from './api'
import type * as ViatgerApi from './viatgerApi'

/** La taula de casos de `useCua`, un per un. */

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
  fetchWaitlist: vi.fn(),
}))
vi.mock('./viatgerApi', async (original) => ({
  ...(await original<typeof ViatgerApi>()),
  fetchDemanaViatger: () => Promise.resolve(false),
}))
vi.mock('@/features/session/useMyProfile', () => ({
  useAccess: () => accessOf({ estat: 'actiu' }),
  useMyProfile: () => ({ data: null }),
  isJunta: () => false,
}))
vi.mock('./useRevealed', () => ({ useRevealed: () => null }))
vi.mock('@/features/gimcana/GimcanaLink', () => ({ GimcanaLink: () => null }))
vi.mock('./ViatgerBlock', () => ({ ViatgerBlock: () => null }))
vi.mock('@/features/home/useHome', async (original) => ({
  ...(await original<typeof HomeHooks>()),
  useHome: () => ({
    profile: { estat: 'actiu', nombre: 'Soci Alfa' },
    hero: event,
    previous: null,
    rest: [],
    summaries: [resum],
    schools: [],
  }),
}))

let event: EventRow
let resum: EventSummary

/** Quatre places: `going` diu quantes en queden. */
function pla(mine: EventSummary['mine'], going: number, canvis: Partial<EventRow> = {}) {
  event = {
    id: 'event-alfa',
    titulo: 'Festa Alfa',
    tipo: 'fiesta',
    starts_at: '2099-01-01T22:00:00Z',
    plazas: 4,
    precio_cents: 0,
    puntos: 10,
    published: true,
    revelat: true,
    cal_confirmacio: false,
    te_cotxes: false,
    ends_at: null,
    ubicacion: null,
    descripcion: null,
    transport_info: null,
    teaser: null,
    reveal_at: null,
    cover_url: null,
    abast: 'comi',
    tancada_at: null,
    acta: null,
    ...canvis,
  } as EventRow
  resum = { ...emptySummary(event.id), mine, going }
  vi.mocked(fetchEvent).mockResolvedValue(event)
  vi.mocked(fetchSummaries).mockImplementation(() => Promise.resolve([resum]))
}
const cua = (posicio: number | null, total: number, meToca = false) => {
  vi.mocked(fetchWaitlist).mockResolvedValue({ posicio, total, meToca })
}

function obre(home = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <UserIdContext.Provider value="alfa">
        <MemoryRouter initialEntries={[home ? '/' : `/esdeveniment/${event.id}`]}>
          <Routes>
            <Route path="/" element={<HomeScreen />} />
            <Route path="/esdeveniment/:id" element={<EventScreen />} />
          </Routes>
        </MemoryRouter>
      </UserIdContext.Provider>
    </QueryClientProvider>,
  )
}

/** Els dos llocs que ho saben: el rellotge de les consultes i el del navegador. */
function xarxa(hiEs: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(hiEs)
  onlineManager.setOnline(hiEs)
  window.dispatchEvent(new Event(hiEs ? 'online' : 'offline'))
}

const tira = (name: RegExp) => screen.findByRole('button', { name })
const aLaCua = () => screen.findByRole('button', { name: /tires\.feta\.cua/, pressed: true })

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  Element.prototype.scrollIntoView = vi.fn()
  vi.mocked(setAnswer).mockReset()
})
afterEach(() => {
  xarxa(true)
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe.each([{ home: false }, { home: true }])('la tira gran (a la paret: $home)', ({ home }) => {
  it('a la cua i em toca: agafo la plaça', async () => {
    pla('espera', 3)
    cua(1, 2, true)
    vi.mocked(setAnswer).mockResolvedValue({ estado: 'si', ple: false, posicio: null })
    obre(home)
    fireEvent.click(await tira(/tires\.pista\.toca.*tires\.entra/))
    expect(await screen.findByRole('dialog', { name: 'resguard.title' })).toBeInTheDocument()
    expect(setAnswer).toHaveBeenCalledExactlyOnceWith(event.id, 'si')
  })

  it('a la cua i no em toca: no es pot tocar, encara que quedi una plaça', async () => {
    pla('espera', 3)
    cua(2, 2)
    obre(home)
    fireEvent.click(await aLaCua())
    expect(setAnswer).not.toHaveBeenCalled()
    expect(screen.queryByText(/tires\.entra/)).not.toBeInTheDocument()
  })

  it('nou i hi ha cua: diu que en fa, i per què', async () => {
    pla(null, 3)
    cua(null, 1)
    obre(home)
    expect(await tira(/tires\.pista\.cua.*tires\.cua/)).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText(/event\.leftQueue/)).toBeInTheDocument()
    expect(screen.queryByText('actions.yes')).not.toBeInTheDocument()
  })

  it('nou, amb més places que gent esperant: hi va', async () => {
    pla(null, 2)
    cua(null, 1)
    obre(home)
    expect(await tira(/tires\.pista\.si.*actions\.yes/)).toBeInTheDocument()
  })

  it('nou i no hi ha cua: hi va', async () => {
    pla(null, 3)
    cua(null, 0)
    obre(home)
    expect(await tira(/tires\.pista\.si.*actions\.yes/)).toBeInTheDocument()
    expect(screen.queryByText(/leftQueue/)).not.toBeInTheDocument()
  })

  it('sense poder llegir la cua, no promet la plaça', async () => {
    pla(null, 3)
    vi.mocked(fetchWaitlist).mockRejectedValue(new Error('Failed to fetch'))
    obre(home)
    expect(await tira(/tires\.pista\.siQueda.*actions\.yes/)).toBeInTheDocument()
  })
})

it('la plaça me l’han presa mentre premia: segueixo a la cua i no hi ha resguard', async () => {
  pla('espera', 3)
  cua(1, 1, true)
  vi.mocked(setAnswer).mockImplementation(() => {
    // La relectura no arriba: el que es veu ha de sortir del que ha tornat la crida.
    vi.mocked(fetchWaitlist).mockReturnValue(new Promise(() => undefined))
    return Promise.resolve({ estado: 'espera', ple: true, posicio: 1 })
  })
  obre()
  fireEvent.click(await tira(/tires\.entra/))
  expect(await screen.findByText('tires.dit.cua')).toBeInTheDocument()
  expect(await aLaCua()).toBeInTheDocument()
  expect(screen.queryByText(/tires\.entra/)).not.toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('nou, i la plaça se l’enduen mentre premo: vaig a la cua', async () => {
  pla(null, 3)
  cua(null, 0)
  vi.mocked(setAnswer).mockImplementation(() => {
    resum = { ...resum, mine: 'espera', going: 4 }
    cua(1, 1)
    return Promise.resolve({ estado: 'espera', ple: true, posicio: 1 })
  })
  obre()
  fireEvent.click(await tira(/actions\.yes/))
  expect(await aLaCua()).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

describe('sense xarxa', () => {
  it('el torn que deia abans no val, i torna quan el servidor el repeteix', async () => {
    pla('espera', 3)
    cua(1, 1, true)
    obre()
    await tira(/tires\.entra/)
    act(() => {
      xarxa(false)
    })
    expect(await aLaCua()).toBeInTheDocument()
    expect(screen.queryByText(/tires\.entra/)).not.toBeInTheDocument()
    act(() => {
      xarxa(true)
    })
    expect(await tira(/tires\.entra/)).toBeInTheDocument()
  })

  it('si se’n va mentre s’envia, la tira penja i no diu que la tinc', async () => {
    pla('espera', 3)
    cua(1, 1, true)
    vi.mocked(setAnswer).mockReturnValue(new Promise(() => undefined))
    obre()
    fireEvent.click(await tira(/tires\.entra/))
    await waitFor(() => {
      expect(setAnswer).toHaveBeenCalled()
    })
    act(() => {
      xarxa(false)
    })
    const penja = await tira(/tires\.entra/)
    expect(penja).toHaveAttribute('data-pendent')
    expect(penja).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByText(/tires\.feta\.si/)).not.toBeInTheDocument()
  })

  it('nou, amb el recompte d’abans: no promet la plaça', async () => {
    pla(null, 3)
    cua(null, 0)
    obre()
    await tira(/tires\.pista\.si.*actions\.yes/)
    act(() => {
      xarxa(false)
    })
    expect(await tira(/tires\.pista\.siQueda.*actions\.yes/)).toBeInTheDocument()
  })
})

it('sense límit de places, qui encara és a la cua la pot agafar', async () => {
  pla('espera', 3, { plazas: null })
  cua(1, 1, true)
  obre(true)
  expect(await tira(/tires\.entra/)).toBeInTheDocument()
})
