import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { UserIdContext } from '@/features/session/context'

import { DoorEvent, DoorSession } from './DoorEvent'

/** A cold offline launch can identify the remembered door for the route. */
const eventId = '00000000-0000-4000-8000-000000000127'
const startsAt = '2026-10-17T19:00:00Z'
const online = vi.hoisted(() => ({ value: false }))

vi.mock('@/lib/useOnline', () => ({ useOnline: () => online.value }))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))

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
