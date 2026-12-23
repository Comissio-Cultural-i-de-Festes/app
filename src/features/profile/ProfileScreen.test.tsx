import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { UserIdContext } from '@/features/session/context'
import type * as QueueModule from '@/lib/queue'

import type * as ProfileApi from './api'
import { ProfileScreen } from './ProfileScreen'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { resolvedLanguage: 'ca', exists: () => false },
  }),
}))
vi.mock('@/App', () => ({ PRIVACY_PATH: '/privacitat', TERMS_PATH: '/condicions' }))
vi.mock('@/lib/supabase', () => ({ supabase: {}, rpc: vi.fn() }))
vi.mock('@/lib/queue', async (original) => ({ ...(await original<typeof QueueModule>()) }))
vi.mock('@/features/session/useMyProfile', () => ({
  isJunta: () => false,
  useAccess: () => ({ closed: false, pending: false }),
  useMyProfile: () => ({ data: { nombre: 'Zelaf' }, isPending: false }),
}))
vi.mock('./api', async (original) => ({
  ...(await original<typeof ProfileApi>()),
  fetchPointsOf: () => Promise.resolve([]),
  fetchAttendedCount: () => Promise.resolve(0),
}))
vi.mock('./Penja', () => ({ Penja: () => <p>les tires</p> }))
vi.mock('./MyCalendarRow', () => ({ MyCalendarRow: () => null }))
vi.mock('./useMyEvents', () => ({ useMyEvents: () => ({ isPending: false, events: [] }) }))

afterEach(() => {
  onlineManager.setOnline(true)
})

it('sense xarxa es diu i es pot reintentar, i els ajustos hi continuen', async () => {
  onlineManager.setOnline(false)
  render(
    <QueryClientProvider client={new QueryClient()}>
      <UserIdContext value="alfa">
        <MemoryRouter>
          <ProfileScreen />
        </MemoryRouter>
      </UserIdContext>
    </QueryClientProvider>,
  )
  expect(await screen.findByRole('alert')).toHaveTextContent('errors.offline')
  expect(screen.getByRole('button', { name: 'actions.retry' })).toBeInTheDocument()
  expect(screen.queryByText('les tires')).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'badges.mine' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'actions.signOut' })).toBeInTheDocument()
})
