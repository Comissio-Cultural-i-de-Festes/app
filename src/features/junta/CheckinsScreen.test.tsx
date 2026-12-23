import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { CheckinsScreen } from './CheckinsScreen'
import type * as CheckinsApi from './checkinsApi'
import type * as EventApi from '@/features/event/api'

/** «Treu-ho» demana confirmació: es vigila la crida a `admin_undo_checkin`. */

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { resolvedLanguage: 'ca', language: 'ca', exists: () => false },
  }),
}))

const undoCheckin = vi.fn<(eventId: string, userId: string) => Promise<void>>()

vi.mock('./checkinsApi', async (original) => {
  const real = await original<typeof CheckinsApi>()
  return {
    ...real,
    fetchCheckins: () => Promise.resolve(FILES),
    undoCheckin: (e: string, u: string) => undoCheckin(e, u),
  }
})

vi.mock('@/features/event/api', async (original) => {
  const real = await original<typeof EventApi>()
  return { ...real, fetchEvent: () => Promise.resolve({ titulo: 'Sopar' }) }
})

const EVENT = '00000000-0000-4000-8000-0000000000e1'
const ALFA = '00000000-0000-4000-8000-0000000000a1'
const BRAVO = '00000000-0000-4000-8000-0000000000a2'

const FILES: CheckinsApi.CheckinRow[] = [ALFA, BRAVO].map((user_id, i) => ({
  user_id,
  nombre: i === 0 ? 'Alfa Bravo' : 'Charlie Delta',
  avatar_url: null,
  checked_in_at: '2026-09-18T20:00:00Z',
  checkin_via: 'ubicacio',
  checkin_dist_m: 4000,
  checkin_precisio_m: 10,
  was_registered: true,
  pagado: null,
  // Charlie va fitxar sense cobertura i va arribar mitja hora més tard.
  arribat_at: i === 0 ? '2026-09-18T20:01:00Z' : '2026-09-18T20:30:00Z',
}))

afterEach(() => {
  onlineManager.setOnline(true)
  vi.clearAllMocks()
})

function munta() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/junta/esdeveniment/${EVENT}/fitxatges`]}>
        <Routes>
          <Route path="/junta/esdeveniment/:id/fitxatges" element={<CheckinsScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

it('diu quan va arribar un fitxatge només si va arribar tard', async () => {
  munta()
  expect(await screen.findAllByText(/junta\.checkins\.late/)).toHaveLength(1)
})

describe('CheckinsScreen, treient un fitxatge', () => {
  it('cada «Treu-ho» diu de qui és', async () => {
    munta()
    const botons = await screen.findAllByRole('button', { name: 'junta.checkins.undo' })

    expect(botons[0]).toHaveAccessibleDescription('Alfa Bravo')
    expect(botons[1]).toHaveAccessibleDescription('Charlie Delta')
  })

  it('un toc a «Treu-ho» no esborra res: demana confirmació', async () => {
    munta()
    const botons = await screen.findAllByRole('button', { name: 'junta.checkins.undo' })
    fireEvent.click(botons[0]!)

    expect(await screen.findByText('junta.checkins.undoSure')).toBeInTheDocument()
    expect(undoCheckin).not.toHaveBeenCalled()
  })

  it('«Cancel·la» ho deixa tal com era', async () => {
    munta()
    fireEvent.click((await screen.findAllByRole('button', { name: 'junta.checkins.undo' }))[0]!)
    fireEvent.click(await screen.findByRole('button', { name: 'actions.cancel' }))

    expect(screen.queryByText('junta.checkins.undoSure')).toBeNull()
    expect(undoCheckin).not.toHaveBeenCalled()
  })

  it('confirmar-ho treu el fitxatge de qui s’ha tocat, i només aquest', async () => {
    undoCheckin.mockResolvedValue()
    munta()
    fireEvent.click((await screen.findAllByRole('button', { name: 'junta.checkins.undo' }))[1]!)
    fireEvent.click(await screen.findByRole('button', { name: 'junta.checkins.undoConfirm' }))

    await waitFor(() => {
      expect(undoCheckin).toHaveBeenCalledTimes(1)
    })
    expect(undoCheckin).toHaveBeenCalledWith(EVENT, BRAVO)
  })
})

it('es pot buscar qui ha fitxat pel cognom', async () => {
  munta()
  fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'delta' } })

  expect(screen.queryByText('Alfa Bravo')).toBeNull()
  expect(screen.getByText('Charlie Delta')).toBeInTheDocument()
})
