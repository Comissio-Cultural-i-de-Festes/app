import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as EventApi from '@/features/event/api'
import type * as MeetingApi from '@/features/event/meetingApi'

import type * as MeetingsApi from './meetingsApi'

// Una reunió que encara no s'ha fet no es pot tancar, i una de tancada es corregeix.

const DEMA = new Date(Date.now() + 86_400_000).toISOString()
const AHIR = new Date(Date.now() - 86_400_000).toISOString()
const meeting = (id: string, starts_at: string, tancada_at: string | null) => ({
  id,
  titulo: `Reunió ${id}`,
  starts_at,
  tancada_at,
  ubicacion: null,
  acta: null,
})

const fetchEvent = vi.fn()
const fetchRoster = vi.fn()
const closeMeeting = vi.fn()

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('react-router', () => ({
  useParams: () => ({ id: 'e1' }),
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/', search: '', key: 'default' }),
  Link: ({ to, children }: { readonly to: string; readonly children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}))
vi.mock('@/features/event/api', async (importOriginal) => ({
  ...(await importOriginal<typeof EventApi>()),
  fetchEvent: () => fetchEvent() as unknown,
}))
vi.mock('@/features/event/meetingApi', async (importOriginal) => ({
  ...(await importOriginal<typeof MeetingApi>()),
  fetchRoster: () => fetchRoster() as unknown,
  closeMeeting: () => closeMeeting() as unknown,
}))
vi.mock('./meetingsApi', async (importOriginal) => ({
  ...(await importOriginal<typeof MeetingsApi>()),
  fetchMeetings: () =>
    Promise.resolve([
      meeting('dema', DEMA, null),
      meeting('ahir', AHIR, null),
      meeting('feta', AHIR, AHIR),
    ]),
}))

const { queHaPassat } = await import('./dit')
const { Meetings } = await import('./JuntaHome')
const { CloseMeetingScreen } = await import('./CloseMeetingScreen')

function munta(element: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{element}</QueryClientProvider>)
}

const reunio = (extra: object) => ({
  id: 'e1',
  titulo: 'Reunió Alfa',
  starts_at: DEMA,
  puntos: 5,
  acta: null,
  tancada_at: null,
  ...extra,
})

beforeEach(() => {
  fetchEvent.mockReset().mockResolvedValue(reunio({}))
  fetchRoster.mockReset().mockResolvedValue([])
})

const href = (name: RegExp) => screen.getByRole('link', { name }).getAttribute('href')

describe('les reunions al rebedor', () => {
  it('la que encara no s’ha fet porta a editar-la, i la passada a tancar-la', async () => {
    munta(<Meetings />)

    await screen.findByRole('link', { name: /Reunió dema/ })
    expect(href(/Reunió dema/)).toBe('/junta/esdeveniment/dema')
    expect(href(/Reunió ahir/)).toBe('/junta/reunio/ahir/tanca')
    expect(screen.getAllByText('meeting.close')).toHaveLength(1)
  })

  it('la tancada té per on corregir qui hi era', async () => {
    munta(<Meetings />)

    await screen.findByRole('link', { name: 'meeting.fix' })
    expect(href(/meeting.fix/)).toBe('/junta/reunio/feta/tanca')
  })
})

describe('tancar abans d’hora', () => {
  it('no hi ha botó de tancar, i sí el camí per editar-la', async () => {
    munta(<CloseMeetingScreen />)

    await screen.findByText('meeting.notYet')
    expect(screen.queryByRole('button', { name: 'meeting.closeCta' })).toBeNull()
    expect(href(/meeting.edit/)).toBe('/junta/esdeveniment/e1')
  })
})

describe('corregir una reunió tancada', () => {
  it('només surt marcat qui consta que hi era', async () => {
    fetchEvent.mockResolvedValue(reunio({ starts_at: AHIR, tancada_at: AHIR }))
    fetchRoster.mockResolvedValue([
      { user_id: 'a', nombre: 'Alfa', estado: 'asistio' },
      { user_id: 'b', nombre: 'Beta', estado: 'si' },
    ])
    munta(<CloseMeetingScreen />)

    expect(await screen.findByRole('button', { name: /Alfa/, pressed: true })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Beta/ })).toHaveAttribute('aria-pressed', 'false')
  })
})

describe('trobar qui hi era', () => {
  it('primer qui havia dit que sí, i es pot buscar sense accents', async () => {
    fetchEvent.mockResolvedValue(reunio({ starts_at: AHIR }))
    fetchRoster.mockResolvedValue([
      { user_id: 'a', nombre: 'Alfa', estado: 'pendent' },
      { user_id: 'b', nombre: 'Núria', estado: 'si' },
    ])
    munta(<CloseMeetingScreen />)

    await screen.findByRole('button', { name: /Alfa/ })
    const noms = screen.getAllByRole('button', { name: /Alfa|Núria/ })
    expect(noms[0]).toHaveTextContent('Núria')

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'nuria' } })
    expect(screen.queryByRole('button', { name: /Alfa/ })).toBeNull()
  })

  it('en tancar-la, la portada dirà quants', async () => {
    fetchEvent.mockResolvedValue(reunio({ starts_at: AHIR }))
    fetchRoster.mockResolvedValue([{ user_id: 'b', nombre: 'Núria', estado: 'si' }])
    closeMeeting.mockResolvedValue({ hi_eren: 1, punts: 5 })
    munta(<CloseMeetingScreen />)

    fireEvent.click(await screen.findByRole('button', { name: 'meeting.closeCta' }))

    await waitFor(() => expect(queHaPassat()?.text).toBe('junta.dit.reunioTancada'))
  })
})

describe('amb la pantalla oberta quan comença la reunió', () => {
  function passaDema() {
    const spy = vi.spyOn(Date, 'now').mockReturnValue(Date.parse(DEMA) + 3_600_000)
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    spy.mockRestore()
  }

  it('el rebedor passa a oferir de tancar-la', async () => {
    munta(<Meetings />)
    await screen.findByRole('link', { name: /Reunió dema/ })

    passaDema()

    expect(href(/Reunió dema/)).toBe('/junta/reunio/dema/tanca')
  })

  it('i la pantalla de tancar ho deixa fer', async () => {
    munta(<CloseMeetingScreen />)
    await screen.findByText('meeting.notYet')

    passaDema()

    expect(screen.getByRole('button', { name: 'meeting.closeCta' })).toBeInTheDocument()
  })
})
