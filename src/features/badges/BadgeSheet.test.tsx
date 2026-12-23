import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { BadgeSheet } from './BadgeSheet'
import type * as BadgeApi from './api'
import { CATALOGUE } from './catalogue'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('./api', async (original) => ({
  ...(await original<typeof BadgeApi>()),
  fetchHolders: () => Promise.resolve([]),
}))

it('un adhesiu guanyat té la descripció un sol cop', () => {
  const card = CATALOGUE[0]
  if (card === undefined) throw new Error('sense catàleg')
  render(
    <QueryClientProvider client={new QueryClient()}>
      <BadgeSheet
        card={card}
        rows={[
          {
            codi: 'primera',
            earned_at: '2026-10-01T10:00:00Z',
            nova: false,
            event_id: null,
            titol: null,
            starts_at: null,
          },
        ]}
        attended={1}
        onClose={() => undefined}
      />
    </QueryClientProvider>,
  )
  expect(screen.getByText('badges.primera.about')).toBeInTheDocument()
  expect(screen.queryByText('badges.primera.done')).not.toBeInTheDocument()
})
