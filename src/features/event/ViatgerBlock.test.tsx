import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'

import { UserIdContext } from '@/features/session/context'

import { ViatgerBlock } from './ViatgerBlock'

/** El mateix bloc a dos llocs de la fitxa: cada cosa surt només en un. */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/features/home/api', () => ({
  homeKeys: { summaries: (ids: string[], desde: string) => ['resum', ...ids, desde] },
  fetchSummaries: () => Promise.resolve([{ event_id: 'e', mine: 'si' }]),
}))
vi.mock('./api', () => ({
  eventKeys: { one: (id: string) => ['event', id] },
  fetchEvent: () => Promise.resolve({ starts_at: '2099-01-01T20:00:00Z', ends_at: null }),
}))
const marca = vi.hoisted(() => vi.fn<() => Promise<unknown>>())
vi.mock('./viatgerApi', () => ({
  viatgerKeys: { demana: () => ['demana'], marca: () => ['marca'] },
  fetchDemanaViatger: () => Promise.resolve(true),
  fetchMevaMarca: marca,
}))

const pinta = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <UserIdContext value="alfa">
        <MemoryRouter>
          <div data-testid="dalt">
            <ViatgerBlock eventId="e" lloc="dalt" />
          </div>
          <div data-testid="baix">
            <ViatgerBlock eventId="e" lloc="baix" />
          </div>
        </MemoryRouter>
      </UserIdContext>
    </QueryClientProvider>,
  )

beforeEach(() => {
  marca.mockReset()
})

it('si falten les dades, el bloc només surt a dalt', async () => {
  marca.mockResolvedValue(null)
  pinta()
  expect(await screen.findByText('viatger.block.missingTitle')).toBeInTheDocument()
  expect(screen.getByTestId('dalt')).toHaveTextContent('viatger.block.missingTitle')
  expect(screen.getByTestId('baix')).toBeEmptyDOMElement()
  // Sobre el cartell mana el color del paper, no el de la pantalla.
  expect(screen.getByRole('heading')).toHaveClass('text-current')
})

it('si ja hi són, només surt a baix', async () => {
  marca.mockResolvedValue({ updated_at: '2098-01-01T00:00:00Z' })
  pinta()
  expect(await screen.findByText('viatger.block.doneTitle')).toBeInTheDocument()
  expect(screen.getByTestId('baix')).toHaveTextContent('viatger.block.doneTitle')
  expect(screen.getByTestId('dalt')).toBeEmptyDOMElement()
})
