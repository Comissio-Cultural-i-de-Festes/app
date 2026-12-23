import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, it, vi } from 'vitest'

import { MemberScreen } from './MemberScreen'

let role = 'member'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { resolvedLanguage: 'ca', exists: () => false },
  }),
}))
vi.mock('@/features/session/useUserId', () => ({ useUserId: () => 'jo' }))
vi.mock('@/features/session/profile', () => ({
  profileKeys: { of: (id: string) => ['profile', id] },
  fetchProfile: () =>
    Promise.resolve({ nombre: 'Alfa', role, estat: 'actiu', curs: null, grau: null }),
}))
// El que no toca aquesta prova: el registre i els dos blocs de sota.
vi.mock('./MemberLedgerBlock', () => ({ MemberLedgerBlock: () => null }))
vi.mock('./ExternBlock', () => ({ ExternBlock: () => null }))
vi.mock('./EstatSociBlock', () => ({ EstatSociBlock: () => <p>baixa</p> }))
vi.mock('./useNormativa', () => ({
  useNormativa: () => ({ pesos: {}, llindars: {}, des_de: null, fins_a: null, llest: false }),
}))
vi.mock('./memberPointsApi', () => ({
  memberPointsKeys: { events: () => ['events'] },
  fetchAjustEvents: () => Promise.resolve([]),
}))
vi.mock('./avisosApi', () => ({
  avisosKeys: { tipus: () => ['tipus'], ofMember: () => ['avisos'] },
  fetchAvisTipus: () => Promise.resolve([]),
  fetchAvisos: () => Promise.resolve([]),
}))

function munta() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/junta/socis/a']}>
        <Routes>
          <Route path="/junta/socis/:id" element={<MemberScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

it('els dos formularis comencen tancats i se n’obre un cada cop', async () => {
  munta()
  const punts = await screen.findByRole('button', { name: 'junta.soci.adjust.title' })
  const avis = screen.getByRole('button', { name: 'junta.soci.avis.open' })
  const desaPunts = () => screen.queryByRole('button', { name: 'junta.soci.adjust.save' })
  const desaAvis = () => screen.queryByRole('button', { name: 'junta.soci.avis.save' })
  expect(desaPunts()).toBeNull()
  expect(desaAvis()).toBeNull()

  fireEvent.click(punts)
  expect(desaPunts()).not.toBeNull()
  expect(desaAvis()).toBeNull()

  fireEvent.click(avis)
  expect(desaPunts()).toBeNull()
  expect(desaAvis()).not.toBeNull()
})

it('al propietari no se li ofereix la baixa, que la base la refusa', async () => {
  munta()
  expect(await screen.findByText('baixa')).toBeInTheDocument()
  cleanup()

  role = 'owner'
  munta()
  await screen.findByRole('button', { name: 'junta.soci.avis.open' })
  expect(screen.queryByText('baixa')).toBeNull()
})
