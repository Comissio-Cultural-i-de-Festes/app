import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { installFakeIndexedDb } from '../../../tests/fakeIndexedDb'

/** La cua de «Soc aquí», amb la cua de debò i una base que respon el que es digui. */
installFakeIndexedDb()

const rpc = vi.fn<(args: { p_client_request_id: string }) => Promise<unknown>>()
const session = vi.hoisted(() => ({ user: 'alfa' }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (_name: string, args: { p_client_request_id: string }) => {
      const answer = rpc(args)
      return { abortSignal: () => answer }
    },
    auth: {
      getSession: () => Promise.resolve({ data: { session: { user: { id: session.user } } } }),
    },
  },
}))

const queue = await import('@/lib/queue')
const { checkInHere, flushCheckins } = await import('./api')
const { failedCheckins, rememberFailed } = await import('./failed')
const { DOOR_TIMEOUT_MS } = await import('@/features/door/api')

const row = (id: string, at: number) => ({
  id,
  eventId: 'e',
  lat: 1,
  lng: 1,
  precisio: 1,
  takenAt: at,
  at,
  tries: 0,
})
const done = { data: { estat: 'fet', punts: 1, metres: 3, walkin: false }, error: null }
const far = { data: { estat: 'lluny', metres: 900, radi: 100 }, error: null }
const refused = { data: null, error: { code: '22P02', message: 'invalid input' } }
const forbidden = { data: null, error: { code: '42501', message: 'nomes socis' } }
const hanging = () => new Promise<never>(() => undefined)

const sent = () => rpc.mock.calls.map(([args]) => args.p_client_request_id)
const left = async () => (await queue.waiting(queue.HERE)).map((r) => (r as { id?: string }).id)

beforeEach(async () => {
  localStorage.clear()
  for (const id of ['alfa', 'bravo']) await queue.clearAllQueues(id)
  rpc.mockReset().mockResolvedValue(done)
  session.user = 'alfa'
  queue.setQueueOwner('alfa')
})

afterEach(() => {
  vi.useRealTimers()
})

describe('buidar la cua', () => {
  it('un refús per permisos surt de la cua i queda com a avís', async () => {
    await queue.put(queue.HERE, row('vetat', 1))
    rpc.mockResolvedValue(forbidden)
    expect(await flushCheckins()).toBe(1)
    expect(await left()).toEqual([])
    expect(failedCheckins('alfa').map((f) => f.estat)).toEqual(['refusat'])
  })

  it('un que el servidor refusa per com és no atura els de darrere', async () => {
    await queue.put(queue.HERE, row('dolent', 1))
    await queue.put(queue.HERE, row('bo', 2))
    rpc.mockResolvedValueOnce(refused)
    expect(await flushCheckins()).toBe(1)
    expect(sent()).toEqual(['dolent', 'bo'])
    expect(await left()).toEqual(['dolent'])
  })

  it('si la sessió canvia de persona a mig fer, la resta es queda', async () => {
    await queue.put(queue.HERE, row('primer', 1))
    await queue.put(queue.HERE, row('segon', 2))
    rpc.mockImplementationOnce(() => {
      queue.setQueueOwner('bravo')
      session.user = 'bravo'
      return Promise.resolve(done)
    })
    await flushCheckins()
    expect(sent()).toEqual(['primer'])
    queue.setQueueOwner('alfa')
    expect(await left()).toEqual(['segon'])
  })

  it('i si el canvi només es veu al testimoni, tampoc no surt', async () => {
    await queue.put(queue.HERE, row('primer', 1))
    session.user = 'bravo'
    expect(await flushCheckins()).toBe(0)
    expect(rpc).not.toHaveBeenCalled()
    expect(await left()).toEqual(['primer'])
  })

  it('un que s’ha tret mentre s’enviava no torna a la cua', async () => {
    await queue.put(queue.HERE, row('tret', 1))
    rpc.mockImplementationOnce(async () => {
      await queue.drop(queue.HERE, 'tret')
      return { data: null, error: { code: '', message: 'Failed to fetch' } }
    })
    await flushCheckins()
    expect(await left()).toEqual([])
  })

  it('en fa un a la vegada, i sense resposta plega i ho deixa per a després', async () => {
    await queue.put(queue.HERE, row('x', 1))
    rpc.mockImplementation(hanging)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const runs = [flushCheckins(), flushCheckins(), flushCheckins()]
    await vi.advanceTimersByTimeAsync(DOOR_TIMEOUT_MS)
    expect(await Promise.all(runs)).toEqual([0, 0, 0])
    expect(sent()).toEqual(['x'])
    expect(await left()).toEqual(['x'])
  })

  it('un refús queda com a avís de qui el va fer', async () => {
    await queue.put(queue.HERE, row('x', 1))
    rpc.mockResolvedValue(far)
    await flushCheckins()
    expect(failedCheckins('alfa')).toMatchObject([{ id: 'x', estat: 'lluny', metres: 900 }])
    expect(failedCheckins('bravo')).toEqual([])
  })
})

describe('el botó', () => {
  it('el que el servidor refusa per permisos no es queda a la cua', async () => {
    rpc.mockResolvedValue(forbidden)
    await expect(checkInHere('e', { lat: 1, lng: 1, precisio: 1 })).rejects.toThrow('nomes socis')
    expect(await left()).toEqual([])
  })

  const fix = { lat: 1, lng: 1, precisio: 1 }

  it('un «lluny» que ja s’ha vist no torna com a avís', async () => {
    let answer: (value: unknown) => void = () => undefined
    rpc.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    const pressed = checkInHere('e', fix)
    await vi.waitFor(() => {
      expect(rpc).toHaveBeenCalledOnce()
    })
    await flushCheckins()
    answer(far)
    expect((await pressed).estat).toBe('lluny')
    expect(rpc).toHaveBeenCalledOnce()
    expect(failedCheckins('alfa')).toEqual([])
  })

  it('fitxar treu l’avís que hi havia d’aquella activitat', async () => {
    const old = { owner: 'alfa', estat: 'lluny', metres: 900, takenAt: 1 } as const
    rememberFailed({ ...old, id: 'a', eventId: 'e' })
    rememberFailed({ ...old, id: 'b', eventId: 'una altra' })
    await checkInHere('e', fix)
    expect(failedCheckins('alfa').map((f) => f.id)).toEqual(['b'])
  })

  it('sense xarxa es queda a la cua, i el buidatge següent l’envia', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: '', message: 'Failed to fetch' } })
    await expect(checkInHere('e', fix)).rejects.toBeDefined()
    expect(await flushCheckins()).toBe(1)
    expect(await left()).toEqual([])
  })
})
