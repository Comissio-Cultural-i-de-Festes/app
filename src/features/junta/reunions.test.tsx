import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import type * as EventApi from '@/features/event/api'
import type * as MeetingApi from '@/features/event/meetingApi'

import type * as MeetingsApi from './meetingsApi'

// Una reunió que encara no s'ha fet no es pot tancar, i una de tancada es corregeix.

const DEMA = new Date(Date.now() + 86_400_000).toISOString()
const AHIR = new Date(Date.now() - 86_400_000).toISOString()
const meeting = (id: string, starts_at: string, tancada_at: string | null) => ({
  id,
  titulo: `Reunió ${id}`,
  starts_at,
  tancada_at,
  ubicacion: null,
  acta: null,
})

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('react-router', () => ({
  useParams: () => ({ id: 'e1' }),
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/', search: '', key: 'default' }),
  Link: ({ to, children }: { readonly to: string; readonly children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}))
vi.mock('@/features/event/api', async (importOriginal) => ({
  ...(await importOriginal<typeof EventApi>()),
  fetchEvent: () =>
    Promise.resolve({ id: 'e1', titulo: 'Reunió Alfa', starts_at: DEMA, puntos: 5, acta: null }),
}))
vi.mock('@/features/event/meetingApi', async (importOriginal) => ({
  ...(await importOriginal<typeof MeetingApi>()),
  fetchRoster: () => Promise.resolve([]),
}))
vi.mock('./meetingsApi', async (importOriginal) => ({
  ...(await importOriginal<typeof MeetingsApi>()),
  fetchMeetings: () =>
    Promise.resolve([
      meeting('dema', DEMA, null),
      meeting('ahir', AHIR, null),
      meeting('feta', AHIR, AHIR),
    ]),
}))

const { Meetings } = await import('./JuntaHome')
const { CloseMeetingScreen } = await import('./CloseMeetingScreen')

function munta(element: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{element}</QueryClientProvider>)
}

const href = (name: RegExp) => screen.getByRole('link', { name }).getAttribute('href')

describe('les reunions al rebedor', () => {
  it('la que encara no s’ha fet porta a editar-la, i la passada a tancar-la', async () => {
    munta(<Meetings />)

    await screen.findByRole('link', { name: /Reunió dema/ })
    expect(href(/Reunió dema/)).toBe('/junta/esdeveniment/dema')
    expect(href(/Reunió ahir/)).toBe('/junta/reunio/ahir/tanca')
    expect(screen.getAllByText('meeting.close')).toHaveLength(1)
  })

  it('la tancada té per on corregir qui hi era', async () => {
    munta(<Meetings />)

    await screen.findByRole('link', { name: 'meeting.fix' })
    expect(href(/meeting.fix/)).toBe('/junta/reunio/feta/tanca')
  })
})

describe('tancar abans d’hora', () => {
  it('no hi ha botó de tancar, i sí el camí per editar-la', async () => {
    munta(<CloseMeetingScreen />)

    await screen.findByText('meeting.notYet')
    expect(screen.queryByRole('button', { name: 'meeting.closeCta' })).toBeNull()
    expect(href(/meeting.edit/)).toBe('/junta/esdeveniment/e1')
  })
})
