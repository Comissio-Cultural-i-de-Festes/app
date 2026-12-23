import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import type * as InvitesApi from './invitesApi'
import { InvitesScreen } from './InvitesScreen'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('react-router', () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/', search: '', key: 'default' }),
  Link: () => null,
}))
vi.mock('./invitesApi', async (original) => ({
  ...(await original<typeof InvitesApi>()),
  fetchInvites: () => Promise.resolve([]),
  fetchPending: () => Promise.resolve([]),
  activeInvite: () => ({ id: 'i1', codi: 'ABC', expires_at: null, max_usos: null }),
  usesOf: () => 0,
}))

const munta = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <InvitesScreen />
    </QueryClientProvider>,
  )

const posa = (nom: 'share' | 'clipboard', value: unknown) => {
  Object.defineProperty(navigator, nom, { configurable: true, value })
}

afterEach(() => {
  posa('share', undefined)
  posa('clipboard', undefined)
})

it('si el mòbil sap compartir, s’obre el full de compartir', async () => {
  const share = vi.fn().mockResolvedValue(undefined)
  posa('share', share)
  munta()

  fireEvent.click(await screen.findByRole('button', { name: 'junta.invites.share' }))

  await waitFor(() => expect(share).toHaveBeenCalledWith({ text: 'junta.invites.shareText' }))
})

it('si no es pot copiar, es diu', async () => {
  posa('clipboard', { writeText: () => Promise.reject(new Error('denegat')) })
  munta()

  fireEvent.click(await screen.findByRole('button', { name: 'junta.invites.copy' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('junta.invites.copyFailed')
})
