import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as ViatgersApi from './viatgersApi'

// Treure la casella esborra documents: sense saber quants, es pregunta igualment.

const fetchApuntats = vi.fn()
const setDemana = vi.fn<(id: string, demana: boolean) => Promise<number>>()

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('react-router', () => ({
  Link: ({ children }: { readonly children: ReactNode }) => <a href="#">{children}</a>,
}))
vi.mock('@/features/event/viatgerApi', () => ({
  viatgerKeys: { demana: (id: string) => ['demana', id] },
  fetchDemanaViatger: () => Promise.resolve(true),
}))
vi.mock('./viatgersApi', async (importOriginal) => ({
  ...(await importOriginal<typeof ViatgersApi>()),
  fetchApuntats: () => fetchApuntats() as unknown,
  setDemana,
}))

const { DemanaViatgerBlock } = await import('./DemanaViatgerBlock')

async function toca() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <DemanaViatgerBlock eventId="e1" tipo="casa_rural" />
    </QueryClientProvider>,
  )
  const casella = await screen.findByRole('button', { name: /junta.viatgers.flag.on/ })
  await waitFor(() => expect(casella).toBeEnabled())
  fireEvent.click(casella)
}

beforeEach(() => {
  fetchApuntats.mockReset()
  setDemana.mockReset().mockResolvedValue(9)
})

describe('treure les dades de viatger sense saber quants les han posat', () => {
  it.each([
    ['la llista ha fallat', () => Promise.reject(new Error('500'))],
    ['la llista encara no ha arribat', () => new Promise(() => undefined)],
  ])('demana confirmació sense número si %s', async (_cas, llista) => {
    fetchApuntats.mockImplementation(llista)
    await toca()

    expect(screen.getByText('junta.viatgers.flag.sureUnknown')).toBeInTheDocument()
    expect(setDemana).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'junta.viatgers.flag.sureCta' }))
    await waitFor(() => expect(setDemana).toHaveBeenCalledWith('e1', false))
  })
})
