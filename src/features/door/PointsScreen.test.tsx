import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'

import { UserIdContext } from '@/features/session/context'

import { PointsScreen } from './PointsScreen'

const EVENT = '00000000-0000-4000-8000-0000000000e1'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, o?: { count?: number }) => [key, o?.count].filter(Boolean).join(' '),
    i18n: { resolvedLanguage: 'ca' },
  }),
}))
vi.mock('@/features/event/api', () => ({
  eventKeys: { one: (id: string) => ['event', id] as const },
  fetchEvent: () =>
    Promise.resolve({ id: EVENT, titulo: 'Festa', starts_at: '2026-12-22T20:00:00Z' }),
}))
vi.mock('@/features/junta/eventFormApi', () => ({
  fetchPointValues: () =>
    Promise.resolve([{ mena: 'motiu', clau: 'montaje', punts: 10, ordre: 1 }]),
}))

const award = vi.fn<(userId: string, requestId: string) => Promise<unknown>>()
const roster = vi.fn<() => Promise<unknown>>()
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (name: string, args: { p_user_id: string; p_client_request_id: string }) =>
      name === 'checkin_roster'
        ? { select: () => roster() }
        : award(args.p_user_id, args.p_client_request_id),
  },
}))

const people = ['a', 'b', 'c'].map((id) => ({
  user_id: id,
  nombre: `Persona ${id}`,
  escola: null,
  curs: null,
  estado: 'asistio',
  pagado: true,
  checked_in: true,
}))
const down = { data: null, error: { message: 'Failed to fetch', code: '' } }

let client: QueryClient

beforeEach(async () => {
  award.mockReset().mockResolvedValue({ data: null, error: null })
  roster.mockReset().mockResolvedValue({ data: people, error: null })
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <UserIdContext.Provider value="jo">
        <MemoryRouter initialEntries={[`/junta/punts/${EVENT}`]}>
          <Routes>
            <Route path="/junta/punts/:eventId" element={<PointsScreen />} />
          </Routes>
        </MemoryRouter>
      </UserIdContext.Provider>
    </QueryClientProvider>,
  )
  await screen.findByText('Persona a')
})

it('si es talla a mitges, tornar-hi només en dona a qui falta', async () => {
  for (const { nombre } of people) fireEvent.click(screen.getByText(nombre))
  award
    .mockResolvedValueOnce({ data: null, error: null })
    .mockResolvedValueOnce({ data: null, error: null })
    .mockResolvedValueOnce(down)
  const motive = await screen.findByText('motive.montaje')
  fireEvent.click(motive)

  expect(await screen.findByRole('alert')).toHaveTextContent('door.gaveSome 2')
  expect(screen.getByRole('status')).toHaveTextContent('door.chosen 1')

  fireEvent.click(motive)
  await screen.findByText('door.gave 1')
  expect(award.mock.calls.map(([id]) => id)).toEqual(['a', 'b', 'c', 'c'])

  // El reintent de «c» porta el mateix identificador; donar-n'hi més, un de nou.
  fireEvent.click(screen.getByText('Persona c'))
  fireEvent.click(motive)
  await waitFor(() => {
    expect(award).toHaveBeenCalledTimes(5)
  })
  const ids = award.mock.calls.map(([, requestId]) => requestId)
  expect(ids[3]).toBe(ids[2])
  expect(new Set(ids).size).toBe(4)
})

it('un refresc que falla deixa els noms, ho diu i es pot tornar a provar', async () => {
  roster.mockResolvedValue(down)
  await act(() => client.invalidateQueries())
  expect(await screen.findByRole('alert')).toHaveTextContent('door.rosterOld')
  expect(screen.getByText('Persona a')).toBeInTheDocument()

  roster.mockResolvedValue({ data: people, error: null })
  fireEvent.click(screen.getByRole('button', { name: 'actions.retry' }))
  await waitFor(() => {
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

it('qui dona els punts no surt a la llista, i es diu per què', async () => {
  expect(screen.queryByText('door.pointsSelf')).toBeNull()
  roster.mockResolvedValue({
    data: [...people, { ...people[0], user_id: 'jo', nombre: 'Persona jo' }],
    error: null,
  })
  await act(() => client.invalidateQueries())
  expect(await screen.findByText('door.pointsSelf')).toBeInTheDocument()
  expect(screen.queryByText('Persona jo')).toBeNull()
  expect(screen.getByText('door.whoIsHere 3')).toBeInTheDocument()
})

it('diu on es donen els punts a qui no hi surt', () => {
  expect(screen.getByRole('link', { name: 'door.fromProfile' })).toHaveAttribute(
    'href',
    '/junta/socis',
  )
})

it('segueix el tema triat: no força el fosc', () => {
  expect(document.documentElement.dataset.tema).toBeUndefined()
})
