import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'

import { UserIdContext } from '@/features/session/context'

import type * as Api from './api'
import { IdeasScreen } from './IdeasScreen'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/features/junta/eventFormApi', () => ({ fetchPointValues: () => Promise.resolve([]) }))
vi.mock('./useIdeaQueue', () => ({ useIdeaQueue: () => ({ queued: 0, online: true }) }))
const access = vi.hoisted(() => ({ closed: false, pending: false }))
vi.mock('@/features/session/useMyProfile', () => ({ useAccess: () => access }))

const idea = (id: string, vots: number) => ({
  id,
  titol: `Idea ${id}`,
  descripcio: null,
  estat: 'oberta',
  vots,
  user_id: 'altre',
  autor: null,
})
const api = vi.hoisted(() => ({ fetchProposals: vi.fn(), vote: vi.fn() }))
vi.mock('./api', async (original) => ({
  ...(await original<typeof Api>()),
  ...api,
  fetchMyVotes: () => Promise.resolve(new Set()),
}))

const pinta = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <UserIdContext value="alfa">
        <MemoryRouter>
          <IdeasScreen />
        </MemoryRouter>
      </UserIdContext>
    </QueryClientProvider>,
  )

beforeEach(() => {
  access.closed = false
  access.pending = false
  api.fetchProposals.mockResolvedValue([idea('u', 3), idea('dos', 1)])
})

it('a qui encara és pendent no li diu que no hi ha idees ni li ofereix proposar-ne', () => {
  access.closed = true
  access.pending = true
  api.fetchProposals.mockResolvedValue([])
  pinta()
  expect(screen.getByText('pending.note')).toBeInTheDocument()
  expect(screen.queryByText('ideas.propose')).toBeNull()
  expect(screen.queryByText('ideas.emptyTitle')).toBeNull()
})

it('l’error de votar surt a la idea que s’ha tocat', async () => {
  api.vote.mockRejectedValue(new Error('boom'))
  pinta()
  const fila = (await screen.findByRole('heading', { name: 'Idea dos' })).closest('article')!
  fireEvent.click(within(fila).getByRole('button', { name: 'ideas.vote' }))
  expect(await within(fila).findByRole('alert')).toBeInTheDocument()
  expect(screen.getAllByRole('alert')).toHaveLength(1)
})
