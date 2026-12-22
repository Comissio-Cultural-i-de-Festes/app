import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as MembersApi from './membersApi'

const setMemberEstat = vi.fn()

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('./membersApi', async (importOriginal) => ({
  ...(await importOriginal<typeof MembersApi>()),
  setMemberEstat: (...args: unknown[]) => setMemberEstat(...args) as unknown,
}))

const { EstatSociBlock } = await import('./EstatSociBlock')

function munta(estat: 'actiu' | 'baixa') {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <EstatSociBlock userId="u1" nombre="Zorim" estat={estat} />
    </QueryClientProvider>,
  )
}
const prem = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  setMemberEstat.mockReset().mockResolvedValue(undefined)
})

describe('donar de baixa', () => {
  it('demana confirmació abans d’enviar res', () => {
    munta('actiu')
    prem('junta.members.signOut')
    expect(screen.getByText('junta.members.signOutSure')).toBeInTheDocument()
    expect(setMemberEstat).not.toHaveBeenCalled()

    prem('actions.cancel')
    expect(screen.queryByText('junta.members.signOutSure')).not.toBeInTheDocument()
    expect(setMemberEstat).not.toHaveBeenCalled()
  })

  it('en confirmar envia la baixa d’aquella persona i ho diu', async () => {
    munta('actiu')
    prem('junta.members.signOut')
    prem('junta.members.signOut')
    expect(await screen.findByText('Zorim · junta.members.gone')).toBeInTheDocument()
    expect(setMemberEstat).toHaveBeenCalledExactlyOnceWith('u1', 'baixa')
  })

  it('si falla ho diu, no dona res per fet i deixa tornar-ho a provar', async () => {
    setMemberEstat.mockRejectedValue(new Error('boom'))
    munta('actiu')
    prem('junta.members.signOut')
    prem('junta.members.signOut')
    expect(await screen.findByRole('alert')).toHaveTextContent('errors.')
    expect(screen.queryByText('Zorim · junta.members.gone')).not.toBeInTheDocument()
    expect(screen.getByText('junta.members.signOutSure')).toBeInTheDocument()
  })
})

describe('tornar a donar d’alta', () => {
  it('envia l’alta', async () => {
    munta('baixa')
    prem('junta.members.bringBack')
    await waitFor(() => {
      expect(setMemberEstat).toHaveBeenCalledExactlyOnceWith('u1', 'actiu')
    })
  })
})
