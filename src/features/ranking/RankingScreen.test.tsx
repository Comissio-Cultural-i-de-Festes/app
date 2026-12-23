import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'

import type { RankingRow } from './api'
import { RankingScreen } from './RankingScreen'

/**
 * Un empat al límit de la llista es comprova sobre les files que veu el soci.
 * La posició es repeteix: no es pot deduir del nombre de files que la precedeixen.
 */

const rows: RankingRow[] = Array.from({ length: 102 }, (_, index) => {
  const position = index === 100 ? 100 : index + 1
  return {
    user_id: String(index),
    nombre: `Zelaf ${String(index + 1)}`,
    posicio: position,
    punts: 120 - position,
    escola: null,
    avatar_url: null,
  }
})

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))

vi.mock('@/features/session/useMyProfile', () => ({ useAccess: () => ({ closed: false }) }))
vi.mock('@/features/session/useUserId', () => ({ useUserId: () => '0' }))

const deltas = vi.hoisted(() => new Map<string, number>())

vi.mock('./useRanking', () => ({
  defaultPeriod: () => null,
  usePeriods: () => ({}),
  useBoard: () => ({
    rows,
    schools: [],
    deltas,
    weekly: new Map(),
    isPending: false,
    isError: false,
  }),
}))

it('mostra totes les persones empatades al tall i plega el bloc d’escoles buit', () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <RankingScreen />
      </MemoryRouter>
    </QueryClientProvider>,
  )

  // Qui mira és el primer: els tres de dalt i el seu tram són els mateixos.
  expect(screen.getAllByRole('listitem')).toHaveLength(3)
  fireEvent.click(screen.getByRole('button', { name: 'ranking.all' }))

  expect(screen.getByText('Zelaf 100')).toBeVisible()
  expect(screen.getByText('Zelaf 101')).toBeVisible()
  expect(screen.queryByText('Zelaf 102')).toBeNull()
  expect(screen.getByText('ranking.cutOff')).toBeVisible()
  expect(screen.queryByRole('heading', { name: 'ranking.schools' })).toBeNull()
})

it('el botó de compartir diu què es comparteix', () => {
  deltas.set('0', 3)
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <RankingScreen />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  expect(screen.getByRole('button', { name: 'share.climbed' })).toBeInTheDocument()
  deltas.clear()
})
