import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, it, vi } from 'vitest'

import { ScoreboardScreen } from './ScoreboardScreen'
import { fetchGimcana } from './api'
import type * as GimcanaApi from './api'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('./api', async (original) => ({
  ...(await original<typeof GimcanaApi>()),
  fetchGimcana: vi.fn(),
  fetchBoard: () => Promise.resolve([]),
}))

it.each([
  ['oberta', 'gimcana.boardEmpty', 'gimcana.closed'],
  ['tancada', 'gimcana.closed', 'gimcana.boardEmpty'],
])('un marcador buit (%s) diu una sola frase', async (estat, surt, noSurt) => {
  vi.mocked(fetchGimcana).mockResolvedValue({ id: 'g1', estat, a_la_cua: 0 } as Awaited<
    ReturnType<typeof fetchGimcana>
  >)
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/e1']}>
        <Routes>
          <Route path="/:id" element={<ScoreboardScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  expect(await screen.findByText(surt)).toBeInTheDocument()
  expect(screen.queryByText(noSurt)).not.toBeInTheDocument()
  expect(screen.queryByText('gimcana.boardNote')).not.toBeInTheDocument()
})
