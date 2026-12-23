import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { NotSaved } from '@/lib/queue'

import type { CheckInResult, ScanRequest, Settled } from './api'
import type * as DoorApi from './api'
import { ScannerScreen } from './ScannerScreen'

/** Què ensenya la porta quan les respostes arriben tard, dos cops o no arriben. */
const EVENT = '00000000-0000-4000-8000-0000000000e1'
const scan = vi.hoisted(() => vi.fn<(request: ScanRequest) => Promise<CheckInResult>>())
const undo = vi.hoisted(() => vi.fn<(target: unknown) => Promise<undefined>>())
const settle = vi.hoisted((): { run: (answer: Settled) => void } => ({ run: () => undefined }))
const vibrate = vi.fn()
let capture: (value: string) => void = () => undefined

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: { nombre?: string; verdict?: string }) =>
      [key, params?.nombre, params?.verdict].filter(Boolean).join(' '),
    i18n: { language: 'ca', resolvedLanguage: 'ca' },
  }),
}))
vi.mock('@/features/event/api', () => ({
  eventKeys: { one: (id: string) => ['event', id] as const },
  fetchEvent: () =>
    Promise.resolve({
      id: EVENT,
      titulo: 'Festa',
      starts_at: '2026-10-17T19:00:00Z',
      precio_cents: 500,
    }),
}))
vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof DoorApi>()),
  fetchRoster: () => Promise.resolve([]),
  scan,
  undo,
}))
vi.mock('./useCamera', () => ({
  useCamera: (_ref: unknown, onCode: (value: string) => void) => {
    capture = onCode
    return { error: null, retry: () => undefined }
  },
}))
vi.mock('./useQueue', () => ({
  queueNotice: () => null,
  useQueue: () => ({ held: [], refresh: () => undefined }),
  useSettled: (handler: (answer: Settled) => void) => {
    settle.run = handler
  },
}))

interface Pending {
  readonly request: ScanRequest
  readonly answer: (result: CheckInResult) => Promise<void>
  readonly fail: (cause: unknown) => Promise<void>
}

/** Cada petició es queda esperant fins que la prova la contesta. */
let sent: Pending[] = []

async function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/junta/escaner/${EVENT}`]}>
        <Routes>
          <Route path="/junta/escaner/:eventId" element={<ScannerScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByText('Festa')
}

function read(token: string): Pending {
  act(() => {
    capture(token)
  })
  return sent.at(-1)!
}

const person = (nombre: string): CheckInResult => ({
  status: 'ok',
  nombre,
  user_id: `id-${nombre}`,
  pagado: true,
})
const card = () => screen.getByRole('status')
const undoButton = () => screen.queryByRole('button', { name: 'actions.undo' })

beforeEach(() => {
  sent = []
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true })
  vibrate.mockReset()
  undo.mockReset().mockResolvedValue(undefined)
  scan.mockReset().mockImplementation(
    (request) =>
      new Promise((resolve, reject) => {
        sent.push({
          request,
          answer: (result) =>
            act(async () => {
              resolve(result)
              await Promise.resolve()
            }),
          fail: (cause) =>
            act(async () => {
              reject(cause instanceof Error ? cause : new Error(String(cause)))
              await Promise.resolve()
            }),
        })
      }),
  )
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('mentre no hi ha resposta', () => {
  it('un QR nou treu el veredicte d’abans, sense «Desfés», i vibra la lectura', async () => {
    await open()
    await read('a').answer(person('Aina'))
    expect(card()).toHaveTextContent('Aina')
    vibrate.mockClear()

    read('b')

    expect(card()).toHaveTextContent('door.checking')
    expect(card()).not.toHaveTextContent('Aina')
    expect(undoButton()).toBeNull()
    expect(vibrate).toHaveBeenCalledExactlyOnceWith([20])
  })

  it('el mateix QR no es torna a enviar, ni passat el refredament', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000)
    await open()
    read('a')
    now.mockReturnValue(9_000)
    read('a')
    expect(scan).toHaveBeenCalledOnce()
  })
})

describe('una resposta que arriba tard', () => {
  it('surt a part amb el seu nom i no toca la targeta', async () => {
    await open()
    const a = read('a')
    const b = read('b')
    await b.answer(person('Biel'))

    await a.answer(person('Aina'))

    expect(card()).toHaveTextContent('Biel')
    expect(card()).not.toHaveTextContent('Aina')
    expect(screen.getByText(/door\.displaced Aina scanner\.ok/)).toBeInTheDocument()
  })

  it('abans que la de la persona d’ara, la targeta continua mirant-ho', async () => {
    await open()
    const a = read('a')
    read('b')

    await a.answer(person('Aina'))

    expect(card()).toHaveTextContent('door.checking')
    expect(card()).not.toHaveTextContent('Aina')
    expect(undoButton()).toBeNull()
  })

  it('un sí no tapa un «no és de la comi»', async () => {
    await open()
    const a = read('a')
    const b = read('b')
    read('c')

    await b.answer({ status: 'not_a_member' })
    await a.answer(person('Aina'))

    expect(screen.getByText(/door\.displacedUnknown scanner\.notAMember/)).toBeInTheDocument()
    expect(screen.queryByText(/Aina/)).toBeNull()
  })

  it('una fallada de la d’ara no s’omple amb la resposta de l’anterior', async () => {
    await open()
    const a = read('a')
    const b = read('b')
    await b.fail(new Error('tall'))

    await a.answer(person('Aina'))

    expect(card()).not.toHaveTextContent('Aina')
  })
})

describe('una resposta que arriba dues vegades', () => {
  it('la del buidatge pinta la targeta desada, i la segona no hi canvia res', async () => {
    await open()
    const a = read('a')
    await a.fail(new Error('tall'))
    const id = a.request.clientRequestId

    act(() => {
      settle.run({ clientRequestId: id, result: person('Aina') })
    })
    expect(card()).toHaveTextContent('Aina')

    act(() => {
      settle.run({ clientRequestId: id, result: { status: 'already_checked_in' } })
    })
    expect(card()).toHaveTextContent('scanner.ok')
  })

  it('la d’un escaneig anterior no toca la targeta', async () => {
    await open()
    const a = read('a')
    await a.fail(new Error('tall'))
    await read('b').answer(person('Biel'))

    act(() => {
      settle.run({ clientRequestId: a.request.clientRequestId, result: person('Aina') })
    })

    expect(card()).toHaveTextContent('Biel')
    expect(screen.queryByText(/Aina/)).toBeNull()
  })
})

describe('«Desfés»', () => {
  it('no s’ofereix per a un QR sense resposta, que pot haver arribat', async () => {
    await open()
    await read('a').fail(new Error('tall'))
    expect(undoButton()).toBeDisabled()
  })

  it('el que s’ha desfet d’un no marca la targeta del següent', async () => {
    let done: () => void = () => undefined
    undo.mockImplementation(
      () =>
        new Promise((resolve) => {
          done = () => {
            resolve(undefined)
          }
        }),
    )
    await open()
    await read('a').answer(person('Aina'))
    fireEvent.click(undoButton()!)
    await read('b').answer(person('Biel'))

    await act(async () => {
      done()
      await Promise.resolve()
    })

    expect(card()).toHaveTextContent('scanner.ok')
    expect(undoButton()).toBeEnabled()
    expect(undo).toHaveBeenCalledExactlyOnceWith({
      kind: 'row',
      eventId: EVENT,
      userId: 'id-Aina',
    })
  })

  it('si falla quan la targeta ja és d’un altre, es diu de qui', async () => {
    let fail: () => void = () => undefined
    undo.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          fail = () => {
            reject(new Error('tall'))
          }
        }),
    )
    await open()
    await read('a').answer(person('Aina'))
    fireEvent.click(undoButton()!)
    read('b')

    await act(async () => {
      fail()
      await Promise.resolve()
    })

    expect(screen.getByText('door.undoFailedLate Aina')).toBeInTheDocument()
    expect(card()).not.toHaveTextContent('Aina')
  })
})

describe('el que es diu en veu alta', () => {
  it('dos veredictes iguals són dos textos nous a la mateixa regió', async () => {
    await open()
    const region = card()
    await read('a').answer({ status: 'not_a_member' })
    const first = region.firstChild
    await read('b').answer({ status: 'not_a_member' })

    expect(card()).toBe(region)
    expect(region.firstChild).not.toBe(first)
  })

  it('si no es pot desar, el mateix QR es torna a provar', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000)
    await open()
    await read('a').fail(new NotSaved(null))
    now.mockReturnValue(4_000)
    read('a')
    expect(scan).toHaveBeenCalledTimes(2)
  })
})
