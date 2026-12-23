import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('react-router', () => ({
  useNavigate: () => vi.fn(),
  Link: ({ to, children }: { readonly to: string; readonly children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}))
vi.mock('@/features/session/useUserId', () => ({ useUserId: () => 'jo' }))
vi.mock('@/ui/Avatar/Avatar', () => ({ Avatar: () => null }))
vi.mock('@/features/proposals/api', () => ({
  proposalKeys: { list: () => ['proposals'] },
  fetchProposals: () =>
    Promise.resolve([
      { id: 'i1', titol: 'Torneig', descripcio: null, estat: 'oberta', vots: 3, user_id: 'altre' },
    ]),
  decide: vi.fn(),
}))
vi.mock('./eventsApi', () => ({
  juntaHorizonIso: () => '2026-01-01T00:00:00Z',
  juntaEventKeys: { list: () => ['junta', 'events'] },
  fetchJuntaEvents: () => Promise.resolve([]),
}))

const { IdeasReviewScreen } = await import('./IdeasReviewScreen')

describe('acceptar una idea', () => {
  it('ofereix fer-ne un pla nou, encara que no n’hi hagi cap', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <IdeasReviewScreen />
      </QueryClientProvider>,
    )

    fireEvent.click(await screen.findByRole('button', { name: 'ideas.accept' }))

    expect(screen.getByRole('link', { name: 'ideas.newEvent' })).toHaveAttribute(
      'href',
      '/junta/esdeveniment/nou?idea=i1',
    )
  })
})
