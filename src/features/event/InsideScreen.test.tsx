import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, it, vi } from 'vitest'

import { UserIdContext } from '@/features/session/context'

import { InsideScreen } from './InsideScreen'
import { fetchEvent } from './api'
import type * as EventApi from './api'
import type * as InsideApi from './insideApi'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('./api', async (original) => ({
  ...(await original<typeof EventApi>()),
  fetchEvent: vi.fn(),
}))
vi.mock('./insideApi', async (original) => ({
  ...(await original<typeof InsideApi>()),
  fetchInside: () => Promise.resolve([{ user_id: 'u1', nombre: 'Sòcia', avatar_url: null }]),
}))
vi.mock('@/features/member/MemberLink', () => ({
  MemberLink: ({ children }: { readonly children: React.ReactNode }) => <a href="/">{children}</a>,
}))

it('quan ja ha passat només hi ha el títol, el dibuix i les cares', async () => {
  vi.mocked(fetchEvent).mockResolvedValue({
    titulo: 'Festa',
    starts_at: '2020-01-01T22:00:00Z',
    ends_at: null,
    ubicacion: 'Sala Alfa',
    plazas: null,
  } as Awaited<ReturnType<typeof fetchEvent>>)
  render(
    <QueryClientProvider client={new QueryClient()}>
      <UserIdContext.Provider value="jo">
        <MemoryRouter initialEntries={['/e1']}>
          <Routes>
            <Route path="/:eventId" element={<InsideScreen />} />
          </Routes>
        </MemoryRouter>
      </UserIdContext.Provider>
    </QueryClientProvider>,
  )
  expect(await screen.findByText('Sòcia')).toBeInTheDocument()
  expect(screen.getByText('inside.countPast')).toHaveClass('sr-only')
  expect(screen.queryByText('inside.now')).not.toBeInTheDocument()
})
