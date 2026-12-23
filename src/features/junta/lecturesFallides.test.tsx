import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as EventApi from '@/features/event/api'
import type * as MeetingApi from '@/features/event/meetingApi'

import type * as DashboardApi from './dashboardApi'
import type * as HoresApi from './horesApi'
import type * as InvitesApi from './invitesApi'
import type * as MembersApi from './membersApi'
import type * as PaymentsApi from './paymentsApi'
import type * as RolesApi from './rolesApi'

// Una lectura fallida es diu i es pot reintentar: mai no es presenta com «no n'hi ha».

const fail = () => Promise.reject(new Error('500'))
const fetchRoster = vi.fn()
const fetchInvites = vi.fn()
const fetchPending = vi.fn()
const fetchRequests = vi.fn()
const fetchQueue = vi.fn()
const fetchAdmins = vi.fn()
const fetchRoleChanges = vi.fn()
const altres = vi.fn()

const EVENT = {
  id: 'e1',
  tipo: 'festa',
  titulo: 'Reunió Alfa',
  starts_at: '2026-01-10T19:00:00.000Z',
  precio_cents: 0,
  puntos: 5,
  acta: null,
}

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('react-router', () => ({
  useParams: () => ({ id: 'e1', eventId: 'e1' }),
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/', search: '', key: 'default' }),
  Link: ({ children }: { readonly children: ReactNode }) => <a href="#">{children}</a>,
}))
vi.mock('@/features/session/useMyProfile', () => ({
  useMyProfile: () => ({ data: { id: 'jo', role: 'owner' } }),
}))
vi.mock('@/features/session/useUserId', () => ({ useUserId: () => 'jo' }))
vi.mock('@/features/event/api', async (importOriginal) => ({
  ...(await importOriginal<typeof EventApi>()),
  fetchEvent: () => Promise.resolve(EVENT),
}))
vi.mock('@/features/event/meetingApi', async (importOriginal) => ({
  ...(await importOriginal<typeof MeetingApi>()),
  fetchRoster: () => fetchRoster() as unknown,
}))
vi.mock('./eventsApi', () => ({
  juntaEventKeys: { list: () => ['events'] },
  juntaHorizonIso: () => '',
  fetchJuntaEvents: () => Promise.resolve([EVENT]),
}))
vi.mock('./invitesApi', async (importOriginal) => ({
  ...(await importOriginal<typeof InvitesApi>()),
  fetchInvites: () => fetchInvites() as unknown,
  fetchPending: () => fetchPending() as unknown,
}))
vi.mock('./paymentsApi', async (importOriginal) => ({
  ...(await importOriginal<typeof PaymentsApi>()),
  fetchAttendees: () => Promise.resolve([]),
  fetchRequests: () => fetchRequests() as unknown,
  fetchQueue: () => fetchQueue() as unknown,
}))
vi.mock('./rolesApi', async (importOriginal) => ({
  ...(await importOriginal<typeof RolesApi>()),
  fetchAdmins: () => fetchAdmins() as unknown,
  fetchRoleChanges: () => fetchRoleChanges() as unknown,
}))

vi.mock('./dashboardApi', async (importOriginal) => ({
  ...(await importOriginal<typeof DashboardApi>()),
  fetchDashboard: () => altres() as unknown,
}))
vi.mock('./horesApi', async (importOriginal) => ({
  ...(await importOriginal<typeof HoresApi>()),
  fetchHoresSocis: () => altres() as unknown,
  fetchHoresPendents: () => altres() as unknown,
}))
vi.mock('./membersApi', async (importOriginal) => ({
  ...(await importOriginal<typeof MembersApi>()),
  fetchAllMembers: () => altres() as unknown,
  fetchSharedPhones: () => Promise.resolve([]),
}))
vi.mock('@/features/session/profile', () => ({
  profileKeys: { of: (id: string) => ['profile', id] },
  fetchProfile: () => altres() as unknown,
}))

const { DashboardScreen } = await import('./DashboardScreen')
const { HoresScreen } = await import('./HoresScreen')
const { MemberScreen } = await import('./MemberScreen')
const { MembersScreen } = await import('./MembersScreen')
const { CloseMeetingScreen } = await import('./CloseMeetingScreen')
const { InvitesScreen } = await import('./InvitesScreen')
const { PaymentsScreen } = await import('./PaymentsScreen')
const { RolesScreen } = await import('./RolesScreen')

function munta(screenElement: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{screenElement}</QueryClientProvider>)
}

const boto = (name: string) => screen.queryByRole('button', { name })

beforeEach(() => {
  for (const mock of [
    fetchRoster,
    fetchInvites,
    fetchPending,
    fetchRequests,
    fetchQueue,
    fetchAdmins,
    fetchRoleChanges,
  ])
    mock.mockReset().mockResolvedValue([])
})

describe('una lectura fallida no és una llista buida', () => {
  it('tancar la reunió: sense llista no hi ha botó, i es pot reintentar', async () => {
    fetchRoster.mockImplementationOnce(fail)
    munta(<CloseMeetingScreen />)

    await screen.findByRole('alert')
    expect(boto('meeting.closeCta')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'actions.retry' }))
    expect(await screen.findByRole('button', { name: 'meeting.closeCta' })).toBeInTheDocument()
  })

  it('invitacions: no diu que no hi ha codi ni ofereix fer-ne un', async () => {
    fetchInvites.mockImplementation(fail)
    fetchPending.mockImplementation(fail)
    munta(<InvitesScreen />)

    expect(await screen.findAllByRole('alert')).toHaveLength(2)
    expect(screen.queryByText('junta.invites.none')).toBeNull()
    expect(screen.queryByText('junta.invites.nobodyWaiting')).toBeNull()
    expect(boto('junta.invites.makeFirst')).toBeNull()
    expect(screen.getAllByRole('button', { name: 'actions.retry' })).toHaveLength(2)
  })

  it('pagaments: les sol·licituds i l’espera no desapareixen', async () => {
    fetchRequests.mockImplementation(fail)
    fetchQueue.mockImplementation(fail)
    munta(<PaymentsScreen />)

    expect(await screen.findAllByRole('alert')).toHaveLength(2)
    expect(screen.getByText('junta.payments.requestsTitle')).toBeInTheDocument()
    expect(screen.getByText('junta.payments.queueTitle')).toBeInTheDocument()
  })

  it('rols: ni «cap canvi», ni nomenar, ni traspassar', async () => {
    fetchAdmins.mockImplementation(fail)
    fetchRoleChanges.mockImplementation(fail)
    munta(<RolesScreen />)

    expect(await screen.findAllByRole('alert')).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: 'actions.retry' })).toHaveLength(2)
    expect(boto('junta.roles.nameAdmin')).toBeNull()
    expect(boto('junta.roles.transfer.start')).toBeNull()
    expect(screen.queryByText('junta.roles.recentEmpty')).toBeNull()
  })
})

describe.each([
  ['estadístiques', DashboardScreen],
  ['hores', HoresScreen],
  ['socis', MembersScreen],
  ['la fitxa d’un soci', MemberScreen],
])('%s', (_nom, Pantalla) => {
  it('si no es llegeix, hi ha botó per tornar-hi i cap xifra', async () => {
    altres.mockReset().mockImplementation(fail)
    munta(<Pantalla />)

    await screen.findByRole('alert')
    expect(screen.queryByText(/ · \d/)).toBeNull()

    const abans = altres.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'actions.retry' }))
    expect(altres.mock.calls.length).toBeGreaterThan(abans)
  })
})
