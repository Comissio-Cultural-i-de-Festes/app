import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as InvitesApi from './invitesApi'
import type * as PaymentsApi from './paymentsApi'

// Passar del límit de places i refusar algú demanen un segon toc.

const letInFromQueue = vi.fn<(id: string) => Promise<void>>()
const setMemberState = vi.fn<() => Promise<void>>()
let places: number | null = 1

const row = (id: string, estado: string) => ({
  id,
  user_id: id,
  pagado: false,
  estado,
  profiles: { nombre: id, avatar_url: null, escola: null, extern: false, curs: null },
})

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('react-router', () => ({
  useParams: () => ({ eventId: 'e1' }),
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/', search: '', key: 'default' }),
  Link: ({ children }: { readonly children: ReactNode }) => <a href="#">{children}</a>,
}))
vi.mock('./eventsApi', () => ({
  juntaEventKeys: { list: () => ['events'] },
  juntaHorizonIso: () => '',
  fetchJuntaEvents: () =>
    Promise.resolve([
      {
        id: 'e1',
        titulo: 'Festa Alfa',
        starts_at: '2030-01-10T19:00:00.000Z',
        precio_cents: 0,
        plazas: places,
      },
    ]),
}))
vi.mock('./paymentsApi', async (importOriginal) => ({
  ...(await importOriginal<typeof PaymentsApi>()),
  fetchAttendees: () => Promise.resolve([row('a', 'si')]),
  fetchRequests: () => Promise.resolve([]),
  fetchQueue: () => Promise.resolve([row('b', 'espera')]),
  letInFromQueue,
}))
vi.mock('./invitesApi', async (importOriginal) => ({
  ...(await importOriginal<typeof InvitesApi>()),
  fetchInvites: () => Promise.resolve([]),
  fetchPending: () =>
    Promise.resolve([
      { id: 'p1', nombre: 'Alfa', escola: null, curs: null, created_at: '2026-01-01T10:00:00Z' },
    ]),
  setMemberState,
}))

const { PaymentsScreen } = await import('./PaymentsScreen')
const { InvitesScreen } = await import('./InvitesScreen')

function munta(element: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{element}</QueryClientProvider>)
}

beforeEach(() => {
  places = 1
  letInFromQueue.mockReset().mockResolvedValue(undefined)
  setMemberState.mockReset().mockResolvedValue(undefined)
})

describe('la llista d’espera', () => {
  it('amb l’activitat plena pregunta abans de fer entrar', async () => {
    munta(<PaymentsScreen />)

    await screen.findByText('junta.payments.seats')
    fireEvent.click(screen.getByRole('button', { name: 'junta.invites.letIn' }))
    expect(letInFromQueue).not.toHaveBeenCalled()
    expect(screen.getByText('junta.payments.fullSure')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'junta.invites.letIn' }))
    await waitFor(() => expect(letInFromQueue).toHaveBeenCalledWith('b'))
  })

  it('amb places lliures entra al primer toc', async () => {
    places = 5
    munta(<PaymentsScreen />)

    await screen.findByText('junta.payments.seats')
    fireEvent.click(screen.getByRole('button', { name: 'junta.invites.letIn' }))
    await waitFor(() => expect(letInFromQueue).toHaveBeenCalledWith('b'))
  })

  it('surt abans de la llista de qui ve', async () => {
    munta(<PaymentsScreen />)

    const espera = await screen.findByText('junta.payments.queue')
    const qui = screen.getByText('junta.payments.whoComes')
    expect(espera.compareDocumentPosition(qui)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })
})

describe('refusar una sol·licitud d’entrada', () => {
  it('demana confirmació', async () => {
    munta(<InvitesScreen />)

    fireEvent.click(await screen.findByRole('button', { name: 'junta.invites.reject' }))
    expect(setMemberState).not.toHaveBeenCalled()
    expect(screen.getByText('junta.invites.rejectSure')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'junta.invites.rejectCta' }))
    await waitFor(() => expect(setMemberState).toHaveBeenCalledWith('p1', 'baixa'))
  })
})
