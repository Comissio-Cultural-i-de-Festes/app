import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'

import { installFakeIndexedDb } from '../tests/fakeIndexedDb'

/**
 * Un mòbil que passa de mà en mà, amb l'app sencera menys les pantalles: de qui és
 * la feina que surt, i què queda a la vista quan la sessió canvia de persona.
 */
installFakeIndexedDb()

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { resolvedLanguage: 'ca', language: 'ca', exists: () => false },
  }),
}))
vi.mock('@/features/shell/RequireOnboarding', () => ({
  RequireOnboarding: () => <input aria-label="esborrany" />,
}))

interface FakeSession {
  user: { id: string }
}
type Listener = (event: string, session: FakeSession | null) => void

const auth = vi.hoisted(() => {
  const state: { session: FakeSession | null; listener: Listener; role: string } = {
    session: null,
    listener: () => undefined,
    role: 'member',
  }
  return state
})
const rpc = vi.hoisted(() => vi.fn<(name: string) => void>())

/** Qualsevol consulta encadenada, que contesta sempre el mateix. */
function answers(data: unknown): unknown {
  const target = () => undefined
  return new Proxy(target, {
    get: (_t, key) =>
      key === 'then'
        ? (ok: (value: unknown) => void) => {
            ok({ data, error: null })
          }
        : () => answers(data),
  })
}

vi.mock('@/lib/supabase', () => ({
  AUTH_STORAGE_KEY: 'sb-prova-auth-token',
  rpc: () => Promise.resolve({ data: null, error: { message: '', code: '' } }),
  supabase: {
    rpc: (name: string) => {
      rpc(name)
      return answers(name === 'check_in' ? { status: 'ok' } : { estat: 'fet', punts: 1 })
    },
    from: (table: string) =>
      answers(
        table === 'profiles'
          ? { id: 'u', role: auth.role, estat: 'actiu', escola: 'salut', extern: false }
          : [],
      ),
    auth: {
      getSession: () => Promise.resolve({ data: { session: auth.session }, error: null }),
      onAuthStateChange: (listener: Listener) => {
        auth.listener = listener
        return { data: { subscription: { unsubscribe: () => undefined } } }
      },
    },
  },
}))

const queue = await import('@/lib/queue')
const { default: App } = await import('./App')

const session = (id: string): FakeSession => ({ user: { id } })

function become(id: string, event = 'SIGNED_IN') {
  auth.session = session(id)
  act(() => {
    auth.listener(event, auth.session)
  })
}

async function open(id: string) {
  auth.session = session(id)
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <App />
      </QueryClientProvider>
    </MemoryRouter>,
  )
  return screen.findByRole('textbox', { name: 'esborrany' })
}

const sent = (name: string) => rpc.mock.calls.filter(([called]) => called === name).length
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)))

async function leftBy(id: string) {
  queue.setQueueOwner(id)
  const at = Date.now()
  await queue.put(queue.HERE, { id: 'h', eventId: 'e', lat: 1, lng: 1, takenAt: at, at, tries: 0 })
  await queue.enqueue({
    clientRequestId: 's',
    eventId: 'e',
    qrToken: null,
    userId: 'x',
    at,
    tries: 0,
  })
  queue.setQueueOwner(null)
}

beforeEach(async () => {
  for (const id of ['alfa', 'bravo']) await queue.clearAllQueues(id)
  rpc.mockClear()
  auth.role = 'member'
})

it('el que va deixar un compte no surt amb el següent, i sí quan torna el seu', async () => {
  await leftBy('alfa')
  await open('bravo')
  await settle()
  expect(sent('check_in_here')).toBe(0)
  expect(sent('check_in')).toBe(0)

  become('alfa')
  await waitFor(() => {
    expect(sent('check_in_here')).toBe(1)
    expect(sent('check_in')).toBe(1)
  })
})

it('en obrir l’app surt el que hi havia de qui la té oberta', async () => {
  await leftBy('alfa')
  await open('alfa')
  await waitFor(() => {
    expect(sent('check_in_here')).toBe(1)
    expect(sent('check_in')).toBe(1)
  })
})

it('els escanejos d’algú altre surten si qui entra és de la junta', async () => {
  auth.role = 'admin'
  await leftBy('alfa')
  await open('bravo')
  await waitFor(() => {
    expect(sent('check_in')).toBe(1)
  })
  expect(sent('check_in_here')).toBe(0)
})

it('un esborrany aguanta un refresc del testimoni, però no un canvi de persona', async () => {
  const draft = await open('alfa')
  fireEvent.change(draft, { target: { value: 'Nom escrit per l’Alfa' } })

  become('alfa', 'TOKEN_REFRESHED')
  expect(screen.getByRole('textbox')).toBe(draft)
  expect(draft).toHaveValue('Nom escrit per l’Alfa')

  become('bravo')
  expect(screen.getByRole('textbox')).toHaveValue('')
})
