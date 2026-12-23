import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, it, vi } from 'vitest'

import { UserIdContext } from '@/features/session/context'
import { fromLocalInput } from '@/features/junta/eventFormApi'

import type * as FormApi from '@/features/junta/eventFormApi'
import type * as Api from './api'
import { MyRideScreen } from './MyRideScreen'
import { OfferRideScreen } from './OfferRideScreen'
import { RidesScreen } from './RidesScreen'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/features/junta/JuntaHeader', () => ({ JuntaHeader: () => null }))
vi.mock('@/features/event/api', () => ({
  eventKeys: { one: (id: string) => ['event', id] },
  fetchEvent: () =>
    Promise.resolve({
      titulo: 'Casa rural',
      starts_at: fromLocalInput('2030-05-10T20:00', 'Europe/Madrid'),
      ends_at: fromLocalInput('2030-05-12T17:00', 'Europe/Madrid'),
    }),
}))
const car = (id: string) => ({
  id,
  event_id: 'e',
  driver_id: id,
  sentit: 'anada',
  origen: 'Mataró',
  places: 3,
  hora_sortida: null,
  notes: null,
  driver: { nombre: id, avatar_url: null },
  seats: [],
})
vi.mock('./api', async (original) => ({
  ...(await original<typeof Api>()),
  fetchRides: () => Promise.resolve([car('un'), car('dos')]),
  joinRide: () => Promise.resolve('altre_cotxe'),
  fetchPhones: () => Promise.resolve([{ user_id: 'dos', nombre: 'Dos', telefon: null }]),
}))
vi.mock('@/features/session/useMyProfile', () => ({
  useMyProfile: () => ({ data: { nombre: 'Un' } }),
}))
vi.mock('./CarDrawing', () => ({ CarDrawing: () => null }))
vi.mock('@/features/junta/eventFormApi', async (original) => ({
  ...(await original<typeof FormApi>()),
  fetchPointValues: () => Promise.resolve([]),
}))

const pinta = (path: string, element: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <UserIdContext value="alfa">
        <MemoryRouter initialEntries={[`/e/${path}`]}>
          <Routes>
            <Route path="/e/:eventId" element={element} />
            <Route path="/e/:eventId/:rideId" element={element} />
          </Routes>
        </MemoryRouter>
      </UserIdContext>
    </QueryClientProvider>,
  )

it('la resposta de pujar surt dins del cotxe tocat', async () => {
  pinta('e', <RidesScreen />)
  const botons = await screen.findAllByRole('button', { name: 'rides.join' })
  fireEvent.click(botons[1]!)
  const avis = await screen.findByRole('status')
  expect(botons[1]!.closest('section')).toContainElement(avis)
})

it('per a la tornada es proposa l’hora que s’acaba', async () => {
  const { container } = pinta('e', <OfferRideScreen />)
  const hora = () => container.querySelector<HTMLInputElement>('input[type="datetime-local"]')!
  await vi.waitFor(() => expect(hora().value).toBe('2030-05-10T18:30'))
  expect(screen.getByText('rides.returnNoteEnd')).toBeInTheDocument()
  fireEvent.click(within(container).getByRole('button', { name: 'rides.sentit.tornada' }))
  expect(hora().value).toBe('2030-05-12T17:00')
})

it('avisar els del cotxe obre WhatsApp amb el missatge i deixa triar a qui', async () => {
  pinta('e/un', <MyRideScreen />)
  const enllac = await screen.findByRole('link', { name: 'rides.nudge' })
  expect(enllac).toHaveAttribute('href', 'https://wa.me/?text=rides.nudgeText')
})
