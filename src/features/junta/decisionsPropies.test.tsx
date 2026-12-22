import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'

import type * as ProposalsApi from '@/features/proposals/api'

import { IdeasReviewScreen } from './IdeasReviewScreen'
import { MembersScreen } from './MembersScreen'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('@/features/session/useUserId', () => ({ useUserId: () => 'jo' }))
vi.mock('./eventsApi', () => ({
  juntaEventKeys: { list: () => ['events'] },
  juntaHorizonIso: () => '',
  fetchJuntaEvents: () => Promise.resolve([]),
}))
const idea = (user_id: string) => ({
  id: `idea-${user_id}`,
  user_id,
  titol: `Idea de ${user_id}`,
  descripcio: null,
  estat: 'oberta',
  vots: 1,
  autor: null,
})
vi.mock('@/features/proposals/api', async (original) => ({
  ...(await original<typeof ProposalsApi>()),
  fetchProposals: () => Promise.resolve([idea('jo'), idea('alfa')]),
}))
const rpc = vi.fn<(name: string) => Promise<unknown>>()
vi.mock('@/lib/supabase', () => {
  const buida = { in: () => buida, order: () => Promise.resolve({ data: [], error: null }) }
  return {
    supabase: { rpc: (name: string) => rpc(name), from: () => ({ select: () => buida }) },
  }
})
vi.mock('./useNormativa', () => ({
  useNormativa: () => ({ pesos: {}, llindars: [], des_de: '', fins_a: '', llest: false }),
}))

const munta = (pantalla: ReactElement) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>{pantalla}</MemoryRouter>
    </QueryClientProvider>,
  )

it('la idea pròpia es pot descartar però no acceptar', async () => {
  munta(<IdeasReviewScreen />)
  const meva = (await screen.findByText('Idea de jo')).closest('li')!
  expect(within(meva).getByText('errors.ideaPropia')).toBeInTheDocument()
  expect(within(meva).queryByRole('button', { name: 'ideas.accept' })).toBeNull()
  expect(within(meva).getByRole('button', { name: 'ideas.discard' })).toBeInTheDocument()

  const altra = screen.getByText('Idea de alfa').closest('li')!
  expect(within(altra).getByRole('button', { name: 'ideas.accept' })).toBeInTheDocument()
})

it('els telèfons repetits surten agrupats, i res si no n’hi ha', async () => {
  const soci = (telefon_9: string, user_id: string, estat = 'actiu') => ({
    telefon_9,
    user_id,
    nombre: user_id,
    avatar_url: null,
    estat,
  })
  rpc.mockResolvedValue({
    data: [
      soci('600000001', 'Alfa'),
      soci('600000001', 'Bravo', 'baixa'),
      soci('600000002', 'Charlie'),
      soci('600000002', 'Delta'),
    ],
    error: null,
  })
  const pantalla = munta(<MembersScreen />)
  const grup = (await screen.findByText('600000001')).closest('li')!
  expect(
    within(grup)
      .getAllByRole('link')
      .map((l) => l.textContent),
  ).toEqual(['Alfa', 'Bravojunta.members.gone'])
  expect(screen.getByText('600000002')).toBeInTheDocument()
  pantalla.unmount()

  rpc.mockResolvedValue({ data: [], error: null })
  munta(<MembersScreen />)
  await screen.findByText('junta.members.emptyActive')
  expect(screen.queryByText('junta.members.shared')).toBeNull()
})
