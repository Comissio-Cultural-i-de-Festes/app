import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Storage from '@/lib/storage'

import type * as EventFormApi from './eventFormApi'
import type { EventDraft, Geo } from './eventFormApi'

// Un desat a mitges no pot fer que el segon intent creï un altre esdeveniment.

const saveEvent = vi.fn<(draft: EventDraft) => Promise<string>>()
const saveGeo = vi.fn<(id: string, geo: Geo | null) => Promise<void>>()
const uploadCover = vi.fn<() => Promise<string>>()

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('react-router', () => ({
  useParams: () => ({}),
  useSearchParams: () => [new URLSearchParams()],
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/', search: '', key: 'default' }),
  Link: ({ children }: { readonly children: ReactNode }) => <a href="#">{children}</a>,
}))
vi.mock('@/lib/storage', async (importOriginal) => ({
  ...(await importOriginal<typeof Storage>()),
  uploadCover: () => uploadCover(),
}))
vi.mock('@/ui/Cover/useCovers', () => ({ useCovers: () => ({ data: undefined }) }))
vi.mock('./GeoPicker', () => ({
  GeoPicker: ({ onChange }: { readonly onChange: (geo: Geo) => void }) => (
    <button type="button" onClick={() => onChange({ lat: 41.5, lng: 2.4, radi_m: 100 })}>
      punt
    </button>
  ),
}))
vi.mock('./eventFormApi', async (importOriginal) => ({
  ...(await importOriginal<typeof EventFormApi>()),
  fetchTemplates: () => Promise.resolve([]),
  fetchPointValues: () => Promise.resolve([]),
  dropOldCovers: () => undefined,
  saveEvent,
  saveGeo,
}))

const { EventFormScreen } = await import('./EventFormScreen')

function munta() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const view = render(
    <QueryClientProvider client={client}>
      <EventFormScreen />
    </QueryClientProvider>,
  )
  const omple = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label, { selector: 'input' }), { target: { value } })
  omple('junta.form.name', 'Festa Alfa')
  omple('junta.form.starts', '2030-01-10T21:00')
  omple('junta.form.ends', '2030-01-11T02:00')
  return view
}

async function publica(vegades: number) {
  fireEvent.click(screen.getByRole('button', { name: 'junta.form.publish' }))
  await waitFor(() => expect(saveEvent.mock.calls.length).toBeGreaterThanOrEqual(vegades))
  await screen.findByRole('alert')
}

beforeEach(() => {
  saveEvent.mockReset().mockResolvedValue('nou-1')
  saveGeo.mockReset().mockResolvedValue(undefined)
  uploadCover.mockReset().mockResolvedValue('nou-1/portada.webp')
  URL.createObjectURL = () => 'blob:portada'
  URL.revokeObjectURL = () => undefined
})

describe('tornar a publicar després d’un desat a mitges', () => {
  it('actualitza quan el que ha fallat és la portada', async () => {
    uploadCover.mockRejectedValue(new Error('sense xarxa'))
    const { container } = munta()
    fireEvent.change(container.querySelector('input[type=file]')!, {
      target: { files: [new File(['x'], 'p.jpg', { type: 'image/jpeg' })] },
    })

    await publica(1)
    await publica(2)

    expect(saveEvent.mock.calls.map(([d]) => d.id)).toEqual([null, 'nou-1'])
  })

  it('actualitza quan el que ha fallat és el mapa', async () => {
    saveGeo.mockRejectedValue(new Error('sense xarxa'))
    munta()
    fireEvent.click(screen.getByRole('button', { name: 'punt' }))

    await publica(1)
    await publica(2)

    expect(saveEvent.mock.calls.map(([d]) => d.id)).toEqual([null, 'nou-1'])
  })
})
