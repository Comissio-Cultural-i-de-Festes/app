import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { CheckInResult, RosterRow, ScanRequest } from './api'
import type * as DoorApi from './api'
import { ManualScreen } from './ManualScreen'

const EVENT = '00000000-0000-4000-8000-0000000000e1'
const scan = vi.hoisted(() => vi.fn<(request: ScanRequest) => Promise<CheckInResult>>())

const row = (nombre: string): RosterRow => ({
  user_id: nombre,
  nombre,
  escola: null,
  curs: null,
  estado: 'si',
  pagado: true,
  checked_in: false,
})

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('@/features/event/api', () => ({
  eventKeys: { one: (id: string) => ['event', id] as const },
  fetchEvent: () =>
    Promise.resolve({
      id: EVENT,
      titulo: 'Festa',
      starts_at: '2026-10-17T19:00:00Z',
      precio_cents: 0,
    }),
}))
vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof DoorApi>()),
  fetchRoster: () => Promise.resolve([row('Núria'), row('Aina')]),
  scan,
}))
vi.mock('./useQueue', () => ({
  queueNotice: () => null,
  useQueue: () => ({ held: [], refresh: () => undefined }),
  useSettled: () => undefined,
}))

let answers: Record<string, (result: CheckInResult) => Promise<void>> = {}

async function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/junta/alta/${EVENT}`]}>
        <Routes>
          <Route path="/junta/alta/:eventId" element={<ManualScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByRole('button', { name: /Aina/ })
}

const button = (name: string) => screen.getByRole('button', { name: new RegExp(name) })
const strip = () => screen.getByRole('status')

beforeEach(() => {
  answers = {}
  scan.mockReset().mockImplementation(
    (request) =>
      new Promise((resolve) => {
        answers[request.userId!] = (result) =>
          act(async () => {
            resolve(result)
            await Promise.resolve()
          })
      }),
  )
})

describe('l’alta pel nom', () => {
  it('surt per ordre alfabètic', async () => {
    await open()
    const names = screen.getAllByRole('button').map((b) => b.textContent)
    expect(names[0]).toContain('Aina')
    expect(names[1]).toContain('Núria')
  })

  it('només es desactiva la fila tocada, i la resposta d’abans no s’emporta la tira', async () => {
    await open()
    fireEvent.click(button('Aina'))
    expect(button('Aina')).toBeDisabled()
    expect(button('Aina')).toHaveTextContent('door.lettingIn')
    expect(button('Núria')).toBeEnabled()

    fireEvent.click(button('Núria'))
    await answers.Aina!({ status: 'ok', user_id: 'Aina', nombre: 'Aina' })

    expect(strip()).toHaveTextContent('Núria')
    expect(strip()).toHaveTextContent('door.checking')
    expect(strip()).not.toHaveTextContent('scanner.ok')
    expect(screen.queryByRole('button', { name: 'actions.undo' })).toBeNull()
    expect(screen.getByText('door.displaced')).toBeInTheDocument()
  })

  it('un «no» no es pinta de verd i la fila es pot tornar a tocar', async () => {
    await open()
    fireEvent.click(button('Aina'))
    await answers.Aina!({ status: 'event_not_open' })

    expect(button('Aina')).toBeEnabled()
    expect(button('Aina').querySelector('[style]')).toHaveStyle({ color: 'var(--ds-error)' })
  })

  it('qui és dins queda en verd i bloquejat', async () => {
    await open()
    fireEvent.click(button('Aina'))
    await answers.Aina!({ status: 'ok', user_id: 'Aina', nombre: 'Aina' })

    expect(button('Aina')).toBeDisabled()
    expect(button('Aina').querySelector('[style]')).toHaveStyle({ color: 'var(--ds-success)' })
  })
})
