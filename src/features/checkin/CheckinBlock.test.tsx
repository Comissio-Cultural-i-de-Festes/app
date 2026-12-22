import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'

import type { EventRow } from '@/lib/schema'

import type * as Api from './api'
import { CheckinBlock } from './CheckinBlock'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'ca' } }),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/features/badges/NewBadgeCard', () => ({ NewBadgeCard: () => null }))
const checkInHere = vi.hoisted(() => vi.fn<() => Promise<unknown>>())
vi.mock('./api', async (original) => ({
  ...(await original<typeof Api>()),
  getFix: () => Promise.resolve({ lat: 1, lng: 1, precisio: 1 }),
  checkInHere,
}))

const onDone = vi.fn()

beforeEach(() => {
  onDone.mockReset()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <CheckinBlock event={{ id: 'e', tipo: 'fiesta' } as EventRow} onDone={onDone} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
})

const press = () => fireEvent.click(screen.getByRole('button'))

it('fitxat: ho avisa, arrenca la tira i ofereix la foto', async () => {
  checkInHere.mockResolvedValue({ estat: 'fet', punts: 10, metres: 3, walkin: false })
  press()
  expect(await screen.findByRole('link', { name: 'checkin.takePhoto' })).toBeInTheDocument()
  expect(onDone).toHaveBeenCalledOnce()
  expect(screen.getByRole('status')).toHaveTextContent('paret.in')
  expect(screen.getByText('checkin.done')).toBeInTheDocument()
  expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'true')
})

it('lluny: ho diu, i es pot tornar a prémer', async () => {
  checkInHere.mockResolvedValue({ estat: 'lluny', metres: 900, radi: 100 })
  press()
  expect(await screen.findByText('checkin.far')).toBeInTheDocument()
  expect(onDone).not.toHaveBeenCalled()
  expect(screen.getByRole('button')).toBeEnabled()
})

it('sense xarxa: diu que és a la cua', async () => {
  checkInHere.mockRejectedValue(new TypeError('Failed to fetch'))
  press()
  expect(await screen.findByText('checkin.queued')).toBeInTheDocument()
})
