import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as RolesApi from './rolesApi'

// «Ara és admin» només es diu quan el servidor ho ha fet.

const setRole = vi.fn<() => Promise<void>>()

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('react-router', () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/', search: '', key: 'default' }),
  Link: ({ children }: { readonly children: ReactNode }) => <a href="#">{children}</a>,
}))
vi.mock('@/features/session/useMyProfile', () => ({
  useMyProfile: () => ({ data: { id: 'jo', role: 'owner' } }),
}))
vi.mock('./TransferBlock', () => ({ TransferBlock: () => null }))
vi.mock('./rolesApi', async (importOriginal) => ({
  ...(await importOriginal<typeof RolesApi>()),
  fetchAdmins: () => Promise.resolve([]),
  fetchRoleChanges: () => Promise.resolve([]),
  fetchMembers: () => Promise.resolve([{ id: 'a', nombre: 'Alfa', role: 'member' }]),
  setRole: () => setRole(),
}))

const { RolesScreen } = await import('./RolesScreen')

async function nomena() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <RolesScreen />
    </QueryClientProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'junta.roles.nameAdmin' }))
  fireEvent.click(await screen.findByRole('button', { name: /Alfa/ }))
}

beforeEach(() => {
  setRole.mockReset()
})

describe('canviar un rol', () => {
  it('si falla, no diu que s’ha fet', async () => {
    setRole.mockRejectedValue(new Error('500'))
    await nomena()

    await screen.findByRole('alert')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('quan el servidor ho fa, ho diu', async () => {
    setRole.mockResolvedValue()
    await nomena()

    expect(await screen.findByRole('status')).toHaveTextContent('junta.roles.now')
  })
})
