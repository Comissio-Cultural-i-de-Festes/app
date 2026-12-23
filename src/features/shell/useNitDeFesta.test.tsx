import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { homeKeys, horizonIso } from '@/features/home/api'

import { useNitDeFesta } from './useNitDeFesta'

vi.mock('@/lib/supabase', () => ({ supabase: {}, rpc: vi.fn() }))

function Root() {
  useNitDeFesta()
  return null
}

function openAt(now: string) {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(now))
  const client = new QueryClient()
  client.setQueryData(homeKeys.upcoming(horizonIso()), [
    { tipo: 'fiesta', starts_at: '2026-12-24T21:00:00Z', ends_at: '2026-12-25T03:00:00Z' },
  ])
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/perfil']}>
        <Root />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  vi.useRealTimers()
})

it('continua fosca quan passa l’hora en punt', () => {
  openAt('2026-12-24T22:57:30Z')
  expect(document.documentElement.dataset.tema).toBe('nit')
  act(() => {
    vi.advanceTimersByTime(4 * 60_000)
  })
  expect(document.documentElement.dataset.tema).toBe('nit')
})

it('abans de la festa és clara', () => {
  openAt('2026-12-24T12:00:00Z')
  expect(document.documentElement.dataset.tema).toBeUndefined()
})

it('en tornar a primer pla es posa en hora sense esperar el minut', () => {
  openAt('2026-12-24T12:00:00Z')
  act(() => {
    vi.setSystemTime(new Date('2026-12-24T22:00:00Z'))
    window.dispatchEvent(new Event('pageshow'))
  })
  expect(document.documentElement.dataset.tema).toBe('nit')
})
