import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import type * as MeetingApi from '@/features/event/meetingApi'
import type * as RankingApi from '@/features/ranking/api'

// Amb canvis sense desar, marxar es pregunta; sense canvis, no.

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('@/features/event/api', () => ({
  eventKeys: { one: (id: string) => ['event', id] },
  fetchEvent: () =>
    Promise.resolve({ id: 'e1', titulo: 'Reunió', starts_at: '2026-01-10T19:00:00Z', puntos: 0 }),
}))
vi.mock('@/features/event/meetingApi', async (original) => ({
  ...(await original<typeof MeetingApi>()),
  fetchRoster: () => Promise.resolve([{ user_id: 'a', nombre: 'Alfa', estado: 'pendent' }]),
}))
vi.mock('@/features/ranking/api', async (original) => ({
  ...(await original<typeof RankingApi>()),
  fetchPeriods: () =>
    Promise.resolve([
      {
        codi: 't1',
        mena: 'tram',
        ordre: 1,
        etiqueta: null,
        starts_at: '2026-09-01T00:00:00Z',
        ends_at: '2027-01-01T00:00:00Z',
      },
    ]),
}))

const { CloseMeetingScreen } = await import('./CloseMeetingScreen')
const { PeriodsScreen } = await import('./PeriodsScreen')

function munta(element: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{element}</MemoryRouter>
    </QueryClientProvider>,
  )
}
const enrere = () => fireEvent.click(screen.getByRole('link', { name: /junta.back/ }))

describe('tancar la reunió', () => {
  it('pregunta només si s’ha marcat algú o escrit l’acta', async () => {
    munta(<CloseMeetingScreen />)
    const alfa = await screen.findByRole('button', { name: /Alfa/ })
    fireEvent.click(alfa)
    fireEvent.click(alfa)
    enrere()
    expect(screen.queryByRole('dialog')).toBeNull()

    fireEvent.click(alfa)
    enrere()
    expect(screen.getByRole('dialog')).toHaveTextContent('junta.form.leaveSure')
  })
})

describe('les dates dels trimestres', () => {
  it('una data canviada no es perd sense avisar', async () => {
    munta(<PeriodsScreen />)
    const [primera] = await screen.findAllByLabelText(/junta.config.periods.starts/, {
      selector: 'input',
    })
    fireEvent.change(primera!, { target: { value: '2026-09-02' } })
    enrere()
    expect(screen.getByRole('dialog')).toHaveTextContent('junta.form.leaveSure')
  })
})
