import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'

import { UserIdContext } from '@/features/session/context'
import { DbError } from '@/lib/db'
import { NotSaved } from '@/lib/queue'

import type * as Api from './api'
import { NewIdeaScreen } from './NewIdeaScreen'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/features/junta/eventFormApi', () => ({ fetchPointValues: () => Promise.resolve([]) }))
vi.mock('@/features/session/useMyProfile', () => ({ useAccess: () => ({ closed: false }) }))
const propose = vi.hoisted(() => vi.fn<() => Promise<void>>())
vi.mock('./api', async (original) => ({ ...(await original<typeof Api>()), propose }))

const refusal = (code: string) =>
  new DbError({ code, message: '', hint: '', details: '', name: '', toJSON: () => ({}) } as never)

beforeEach(() => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <UserIdContext value="alfa">
        <MemoryRouter initialEntries={['/idees/nova?titol=Una%20idea']}>
          <Routes>
            <Route path="/idees" element={<p>la llista</p>} />
            <Route path="/idees/nova" element={<NewIdeaScreen />} />
          </Routes>
        </MemoryRouter>
      </UserIdContext>
    </QueryClientProvider>,
  )
})

const publish = () => fireEvent.click(screen.getByRole('button', { name: 'ideas.publish' }))

it('si la xarxa falla, va a la llista: la idea ja és a la cua', async () => {
  expect(navigator.onLine).toBe(true)
  propose.mockRejectedValue(new TypeError('Failed to fetch'))
  publish()
  expect(await screen.findByText('la llista')).toBeInTheDocument()
})

it.each([
  ['un refús', refusal('23514')],
  ['una que no s’ha pogut apuntar', new NotSaved(null)],
])('%s es queda amb el text i el motiu', async (_name, cause) => {
  propose.mockRejectedValue(cause)
  publish()
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.getByDisplayValue('Una idea')).toBeInTheDocument()
})
