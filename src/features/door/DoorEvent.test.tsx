import { PostgrestError } from '@supabase/supabase-js'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { UserIdContext } from '@/features/session/context'
import { DbError } from '@/lib/db'

import { DOOR_PATIENCE_MS, DoorEvent, DoorSession } from './DoorEvent'

/** Una arrencada en fred sense xarxa pot identificar la porta recordada per a
 *  la ruta. */
const eventId = '00000000-0000-4000-8000-000000000127'
const startsAt = '2026-10-17T19:00:00Z'
const online = vi.hoisted(() => ({ value: false }))
const fetchEvent = vi.hoisted(() => vi.fn<() => Promise<unknown>>())

vi.mock('@/lib/useOnline', () => ({ useOnline: () => online.value }))
vi.mock('@/features/event/api', () => ({
  eventKeys: { one: (id: string) => ['event', id] as const },
  fetchEvent,
}))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))

beforeEach(() => {
  fetchEvent.mockReset()
  fetchEvent.mockReturnValue(new Promise(() => undefined))
})

afterEach(() => {
  vi.useRealTimers()
  localStorage.clear()
  online.value = false
})

it('uses only the current account and route until a live result arrives', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(startsAt))
  localStorage.setItem(
    'comi.junta.portes.prova',
    JSON.stringify({
      desat: Date.now(),
      portes: [{ id: eventId, titulo: 'Sala de prova', starts_at: startsAt, ends_at: null }],
    }),
  )

  const client = new QueryClient()
  const session = (userId: string) => (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <UserIdContext value={userId}>
          <DoorSession id={eventId} backTo="/junta">
            {(identity) => <DoorEvent identity={identity} />}
          </DoorSession>
        </UserIdContext>
      </MemoryRouter>
    </QueryClientProvider>
  )
  const { rerender } = render(session('altra'))
  expect(screen.getByRole('alert')).toHaveTextContent('door.eventNotSaved')
  expect(screen.queryByText('Sala de prova')).toBeNull()
  rerender(session('prova'))
  expect(screen.getByText('Sala de prova')).toBeVisible()
  expect(screen.getByText('junta.home.recordades.title')).toBeVisible()
  rerender(
    <DoorEvent identity={{ titulo: null, starts_at: startsAt, savedAt: null, priceCents: null }} />,
  )
  expect(screen.getByText('? ? ?')).toBeVisible()
  expect(screen.queryByText('Sala de prova')).toBeNull()
})

describe('amb una xarxa que diu que hi és i no contesta', () => {
  const live = { id: eventId, titulo: 'Sala viva', starts_at: startsAt, precio_cents: 500 }
  const gone = () => new Error('Failed to fetch')

  function open() {
    online.value = true
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <UserIdContext value="prova">
            <DoorSession id={eventId} backTo="/junta">
              {(identity) => <DoorEvent identity={identity} />}
            </DoorSession>
          </UserIdContext>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    return client
  }

  const remember = () => {
    localStorage.setItem(
      'comi.junta.portes.prova',
      JSON.stringify({
        desat: Date.now(),
        portes: [
          {
            id: eventId,
            titulo: 'Sala desada',
            starts_at: new Date().toISOString(),
            ends_at: null,
          },
        ],
      }),
    )
  }

  it('la porta oberta no es tanca quan falla el refresc', async () => {
    fetchEvent.mockResolvedValueOnce(live).mockRejectedValue(gone())
    const client = open()
    expect(await screen.findByText('Sala viva')).toBeVisible()

    await act(() => client.refetchQueries())
    await waitFor(() => {
      expect(client.getQueryState(['event', eventId])?.status).toBe('error')
    })
    expect(screen.getByText('Sala viva')).toBeVisible()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('obre amb la porta desada si la consulta falla per la xarxa', async () => {
    remember()
    fetchEvent.mockRejectedValue(gone())
    open()
    expect(await screen.findByText('Sala desada')).toBeVisible()
  })

  it('i també si no contesta ningú, sense esperar que falli', async () => {
    vi.useFakeTimers()
    remember()
    open()
    expect(screen.getByRole('status')).toHaveTextContent('door.eventLoading')
    await act(() => vi.advanceTimersByTimeAsync(DOOR_PATIENCE_MS))
    expect(screen.getByText('Sala desada')).toBeVisible()
  })

  it('una resposta sí que tanca: l’esdeveniment ja no hi és, o no hi pots entrar', async () => {
    remember()
    fetchEvent.mockResolvedValue(null)
    open()
    expect(await screen.findByRole('alert')).toHaveTextContent('door.eventUnavailable')

    fetchEvent.mockRejectedValue(
      new DbError(new PostgrestError({ code: '42501', message: 'x', details: '', hint: '' })),
    )
    open()
    await waitFor(() => {
      expect(screen.getAllByRole('alert')).toHaveLength(2)
    })
    expect(screen.queryByText('Sala desada')).toBeNull()
  })
})

it('la porta desada que ja és oberta no es tanca mentre es torna a preguntar', async () => {
  online.value = true
  localStorage.setItem(
    'comi.junta.portes.prova',
    JSON.stringify({
      desat: Date.now(),
      portes: [
        {
          id: eventId,
          titulo: 'Sala de prova',
          starts_at: new Date().toISOString(),
          ends_at: null,
        },
      ],
    }),
  )
  fetchEvent.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <UserIdContext value="prova">
          <DoorSession id={eventId} backTo="/junta">
            {(identity) => <DoorEvent identity={identity} />}
          </DoorSession>
        </UserIdContext>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByText('Sala de prova')

  // Penja, com quan es torna a l'app amb mala cobertura.
  act(() => void client.invalidateQueries())
  await waitFor(() => {
    expect(fetchEvent).toHaveBeenCalledTimes(2)
  })
  expect(screen.getByText('Sala de prova')).toBeVisible()
})
