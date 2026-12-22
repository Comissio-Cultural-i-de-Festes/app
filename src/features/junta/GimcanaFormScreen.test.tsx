import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as GimcanaApi from '@/features/gimcana/api'

// Desar el formulari sense saber què hi ha esborra les proves i les fotos.

const fetchGimcana = vi.fn()

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('react-router', () => ({
  useParams: () => ({ id: 'e1' }),
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/', search: '', key: 'default' }),
  Link: ({ children }: { readonly children: ReactNode }) => <a href="#">{children}</a>,
}))
vi.mock('@/features/event/api', () => ({
  eventKeys: { one: (id: string) => ['event', id] },
  fetchEvent: () => Promise.resolve(null),
}))
vi.mock('@/features/gimcana/api', async (importOriginal) => ({
  ...(await importOriginal<typeof GimcanaApi>()),
  fetchGimcana: () => fetchGimcana() as unknown,
  fetchTeams: () => Promise.resolve([]),
  fetchPeople: () => Promise.resolve([]),
}))

const { GimcanaFormScreen } = await import('./GimcanaFormScreen')

function munta() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <GimcanaFormScreen />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  fetchGimcana.mockReset()
})

describe('el formulari de la gimcana sense saber què hi ha', () => {
  it('mentre llegeix no hi ha res per desar', () => {
    fetchGimcana.mockReturnValue(new Promise(() => undefined))
    munta()

    expect(screen.queryByRole('button', { name: 'junta.gimcana.publish' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'junta.gimcana.addProva' })).toBeNull()
  })

  it('si la lectura falla, ho diu, deixa reintentar i no deixa desar', async () => {
    fetchGimcana.mockRejectedValueOnce(new Error('500')).mockResolvedValue({ estat: 'no_hi_es' })
    munta()

    await screen.findByRole('alert')
    expect(screen.queryByRole('button', { name: 'junta.gimcana.publish' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'actions.retry' }))
    expect(await screen.findByRole('button', { name: 'junta.gimcana.publish' })).toBeInTheDocument()
  })
})
