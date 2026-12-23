import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'

import { DiptychScreen } from './DiptychScreen'
import type * as PhotoApi from './api'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'ca' } }),
}))
vi.mock('@/lib/useSignedUrls', () => ({ useSignedUrls: () => ({ data: new Map() }) }))
vi.mock('./api', async (original) => ({
  ...(await original<typeof PhotoApi>()),
  fetchNights: () =>
    Promise.resolve(
      ['a', 'b'].map((id) => ({
        event_id: id,
        titulo: `Festa ${id}`,
        starts_at: '2026-10-01T20:00:00Z',
        entry_photo_url: 'e',
        exit_photo_url: 'x',
        checked_in_at: '2026-10-01T20:00:00Z',
        exit_photo_at: '2026-10-02T01:00:00Z',
      })),
    ),
}))

it('les hores d’una nit van amb guionet', async () => {
  const { container } = render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <DiptychScreen />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByText('Festa b')
  expect(container).toHaveTextContent(/\d\d:\d\d - \d\d:\d\d/)
  expect(container).not.toHaveTextContent('→')
})
