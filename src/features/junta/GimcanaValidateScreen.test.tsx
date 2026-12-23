import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as GimcanaApi from '@/features/gimcana/api'
import type * as Storage from '@/lib/storage'

// No es pot validar una foto que no s'ha vist, i un «Desfés» que falla es diu.

const sign = vi.fn(() => Promise.resolve<string | null>('blob:foto'))
const signed = vi.fn(() => new Map<string, string>())

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('react-router', () => ({
  useParams: () => ({ eventId: 'e1' }),
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/', search: '', key: 'default' }),
  Link: ({ children }: { readonly children: ReactNode }) => <a href="#">{children}</a>,
}))
vi.mock('@/features/event/api', () => ({
  eventKeys: { one: (id: string) => ['event', id] },
  fetchEvent: () => Promise.resolve(null),
}))
vi.mock('@/lib/storage', async (importOriginal) => ({
  ...(await importOriginal<typeof Storage>()),
  signedUrlQuery: () => ({ queryKey: ['foto'], queryFn: () => sign() }),
}))
vi.mock('@/lib/useSignedUrls', () => ({
  useSignedUrls: () => ({ data: signed() }),
}))
vi.mock('@/features/gimcana/api', async (importOriginal) => ({
  ...(await importOriginal<typeof GimcanaApi>()),
  fetchQueue: () =>
    Promise.resolve([
      { id: 's1', path: 'x/a.jpg', prova: 'Barret', punts: 10, qui: 'Alfa', equip_ordre: 1 },
      { id: 's2', path: 'x/b.jpg', prova: 'Cadira', punts: 5, qui: 'Beta', equip_ordre: 2 },
    ]),
  decideProva: () => Promise.resolve('validada'),
  undoProva: () => Promise.reject(new Error('500')),
}))

const { GimcanaValidateScreen } = await import('./GimcanaValidateScreen')

async function munta() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const view = render(
    <QueryClientProvider client={client}>
      <GimcanaValidateScreen />
    </QueryClientProvider>,
  )
  const val = await screen.findByRole('button', { name: 'junta.gimcana.yes' })
  return { val, img: view.container.querySelector('img')! }
}

describe('validar la gimcana', () => {
  beforeEach(() => {
    sign.mockReset().mockResolvedValue('blob:foto')
    signed.mockReset().mockReturnValue(new Map([['x/a.jpg', 'blob:foto']]))
  })

  it('els botons esperen que la foto es vegi', async () => {
    const { val, img } = await munta()

    expect(val).toBeDisabled()
    expect(screen.getByRole('button', { name: 'junta.gimcana.no' })).toBeDisabled()
    fireEvent.load(img)
    expect(val).toBeEnabled()
  })

  it('una foto que no arriba es diu i es pot tornar a demanar', async () => {
    const { val, img } = await munta()

    fireEvent.error(img)
    expect(screen.getByRole('alert')).toHaveTextContent('junta.gimcana.photoFailed')
    expect(screen.getByRole('button', { name: 'actions.retry' })).toBeInTheDocument()
    expect(val).toBeDisabled()
  })

  it('amb la foto trencada es pot refusar o passar a la següent, però no donar per bona', async () => {
    const { val, img } = await munta()

    fireEvent.error(img)
    expect(val).toBeDisabled()
    expect(screen.getByRole('button', { name: 'junta.gimcana.no' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'junta.gimcana.skip' }))
    expect(screen.getByText('Cadira')).toBeInTheDocument()
  })

  it('una foto sense firma es diu i no atura la cua', async () => {
    sign.mockResolvedValue(null)
    signed.mockReturnValue(new Map())
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <GimcanaValidateScreen />
      </QueryClientProvider>,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent('junta.gimcana.photoFailed')
    expect(screen.getByRole('button', { name: 'junta.gimcana.no' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'junta.gimcana.yes' })).toBeDisabled()
  })

  it('un «Desfés» que falla ho diu', async () => {
    const { val, img } = await munta()
    fireEvent.load(img)
    fireEvent.click(val)

    fireEvent.click(await screen.findByRole('button', { name: 'actions.undo' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})
