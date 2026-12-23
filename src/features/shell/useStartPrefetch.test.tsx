import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'

import { UserIdContext } from '@/features/session/context'

import { useStartPrefetch } from './useStartPrefetch'

vi.mock('./startPrefetch', () => ({
  prefetchHome: () => Promise.resolve(),
  prefetchJunta: () => Promise.resolve(),
}))

const wrapper = ({ children }: { readonly children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>
    <UserIdContext value="u">
      <MemoryRouter>{children}</MemoryRouter>
    </UserIdContext>
  </QueryClientProvider>
)

it.each([
  ['actiu', true, true],
  ['actiu', false, false],
  ['pendent', true, false],
  ['baixa', true, false],
])('estat %s amb escola %s: deixa passar sense perfil, %s', (estat, escola, passes) => {
  localStorage.setItem(
    'comi.start-hint',
    JSON.stringify({ user: 'u', estat, role: 'member', escola }),
  )
  expect(renderHook(() => useStartPrefetch(undefined), { wrapper }).result.current).toBe(passes)
})

it('sense pista s’espera el perfil', () => {
  localStorage.clear()
  expect(renderHook(() => useStartPrefetch(undefined), { wrapper }).result.current).toBe(false)
})
