import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'

import { UserIdContext } from '@/features/session/context'
import { DbError } from '@/lib/db'
import type { EventRow } from '@/lib/schema'

import { CheckinBlock } from './CheckinBlock'
import type * as Api from './api'
import { PositionFailure, type Verdict, checkInHere, getFix, queuedCheckins } from './api'

/** El resultat de «Soc aquí» surt sobre la tira, que és fixa, i no al final de la pàgina. */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'ca' } }),
}))
vi.mock('./api', async (original) => ({
  ...(await original<typeof Api>()),
  getFix: vi.fn(),
  checkInHere: vi.fn(),
  queuedCheckins: vi.fn(),
}))
vi.mock('@/features/badges/NewBadgeCard', () => ({ NewBadgeCard: () => null }))

const onDone = vi.fn()
const event = { id: 'e1', tipo: 'fiesta' } as EventRow

function toca() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <UserIdContext value="u1">
        <MemoryRouter>
          <CheckinBlock event={event} onDone={onDone} />
        </MemoryRouter>
      </UserIdContext>
    </QueryClientProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: /checkin\.here/ }))
}
const avis = async (key: string) => {
  const text = await screen.findByText(key)
  expect(text.closest('.tires-avis')).not.toBeNull()
  expect(text.closest('.peu-tires')).not.toBeNull()
  expect(screen.queryByText('paret.in')).not.toBeInTheDocument()
  expect(onDone).not.toHaveBeenCalled()
}

beforeEach(() => {
  onDone.mockReset()
  vi.mocked(getFix).mockResolvedValue({ lat: 1, lng: 1, precisio: 5 })
  vi.mocked(queuedCheckins).mockResolvedValue([])
})

it.each([
  ['lluny', 'checkin.far'],
  ['tancat', 'checkin.closed'],
  ['sense_lloc', 'checkin.noPlace'],
  ['no_hi_es', 'checkin.gone'],
])('%s es diu sobre la tira', async (estat, key) => {
  vi.mocked(checkInHere).mockResolvedValue({ estat } as Verdict)
  toca()
  await avis(key)
})

it('sense permís d’ubicació també', async () => {
  vi.mocked(getFix).mockRejectedValue(new PositionFailure('denied'))
  toca()
  await avis('checkin.nofix.denied')
})

it('sense cobertura, la tira penja i no convida a tornar-hi', async () => {
  vi.mocked(checkInHere).mockImplementation(() => {
    vi.mocked(queuedCheckins).mockResolvedValue([{ eventId: 'e1' } as Api.QueuedCheckin])
    return Promise.reject(new Error('Failed to fetch'))
  })
  toca()
  await avis('checkin.queued')
  expect(screen.getByRole('button', { name: /checkin\.(here|pending)/ })).toHaveAttribute(
    'data-pendent',
  )
})

it('un refús del servidor no es fa passar per falta de cobertura', async () => {
  vi.mocked(checkInHere).mockRejectedValue(
    new DbError({ code: '42501', message: 'nomes socis', details: '', hint: '' } as never),
  )
  toca()
  await avis('errors.forbidden')
  expect(screen.queryByText('checkin.queued')).not.toBeInTheDocument()
})

it('només diu que hi ets quan ho ha dit el servidor', async () => {
  let respon!: (v: Verdict) => void
  vi.mocked(checkInHere).mockReturnValue(
    new Promise((resolve) => {
      respon = resolve
    }),
  )
  toca()
  await waitFor(() => {
    expect(checkInHere).toHaveBeenCalled()
  })
  expect(screen.queryByText('paret.in')).not.toBeInTheDocument()
  respon({ estat: 'fet', punts: 10, metres: 3, walkin: false })
  expect(await screen.findAllByText('paret.in')).not.toHaveLength(0)
  expect(onDone).toHaveBeenCalledOnce()
})
