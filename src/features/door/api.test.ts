import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { CheckInStatus } from '@/design/states'
import type * as Queue from '@/lib/queue'

/**
 * La cua de darrere de l'escàner.
 *
 * El que s'aferma aquí és l'ordre: un escaneig s'escriu ABANS d'enviar-se i
 * s'esborra després que arribi. Escriure-ho després d'una fallada perdria totes
 * les peticions que es queden penjades en lloc de fallar, que en un soterrani
 * amb dos-cents mòbils són la majoria.
 */

const rpc = vi.fn()
const store = new Map<string, unknown>()
/** El mòbil es nega a escriure res: mode privat, disc ple, obertura bloquejada. */
const disk = { refuses: false }

// `check_in` passa per un constructor que accepta un senyal, i una petició
// avortada es resol amb un error en lloc de rebutjar-se, que és el que fa
// postgrest-js amb un fetch cancel·lat. La resta espera la crida tal com arriba.
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => {
      const answer = rpc(...args) as Promise<unknown>
      return {
        abortSignal: (signal: AbortSignal) =>
          new Promise((resolve) => {
            signal.addEventListener('abort', () => {
              resolve({ data: null, error: { message: 'AbortError: aborted', code: '' } })
            })
            void answer.then(resolve)
          }),
        then: (ok: (value: unknown) => unknown, ko: (error: unknown) => unknown) =>
          answer.then(ok, ko),
      }
    },
  },
}))

vi.mock('@/lib/queue', async (importOriginal) => ({
  ...(await importOriginal<typeof Queue>()),
  enqueue: (scan: { clientRequestId: string }) => {
    if (disk.refuses) return Promise.resolve(false)
    store.set(scan.clientRequestId, scan)
    return Promise.resolve(true)
  },
  dequeue: (id: string) => {
    store.delete(id)
    return Promise.resolve(true)
  },
  setHeld: (id: string, held: unknown) => {
    const row = store.get(id) as Record<string, unknown> | undefined
    if (row !== undefined) store.set(id, { ...row, held: held ?? undefined })
    return Promise.resolve()
  },
  // Igual que el real: una entrada que algú ha esborrat no es torna a escriure.
  bumpTries: (scan: { clientRequestId: string; tries: number }) => {
    if (store.has(scan.clientRequestId)) {
      store.set(scan.clientRequestId, { ...scan, tries: scan.tries + 1 })
    }
    return Promise.resolve()
  },
  pending: () => Promise.resolve([...store.values()]),
}))

const { NotSaved } = await import('@/lib/queue')
const {
  DOOR_TIMEOUT_MS,
  DoorTimeout,
  awardPoints,
  flushQueue,
  outcomeFromFailure,
  presentationOf,
  resendHeld,
  settleOutcome,
  scan,
  undo,
  undoTargetOf,
} = await import('./api')

const EVENT = '00000000-0000-4000-8000-0000000000e1'
const TOKEN = 'fd6b16d0-1030-4b84-a8d9-3db4b9fa6205'

function request(id: string) {
  return { clientRequestId: id, eventId: EVENT, qrToken: TOKEN, userId: null }
}

beforeEach(() => {
  store.clear()
  disk.refuses = false
  rpc.mockReset()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('a scan at the door', () => {
  it('leaves nothing behind when it gets through', async () => {
    rpc.mockResolvedValue({ data: { status: 'ok', nombre: 'Alfa' }, error: null })

    await expect(scan(request('a'))).resolves.toMatchObject({ status: 'ok' })
    expect(store.size).toBe(0)
  })

  it('keeps the scan when the network does not answer', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'network', code: '' } })

    await expect(scan(request('b'))).rejects.toBeDefined()
    expect(store.has('b')).toBe(true)
  })

  it('resends what is waiting, oldest first, and clears it', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'network', code: '' } })
    await expect(scan(request('one'))).rejects.toBeDefined()
    await expect(scan(request('two'))).rejects.toBeDefined()

    rpc.mockReset()
    rpc.mockResolvedValue({ data: { status: 'ok' }, error: null })

    await expect(flushQueue()).resolves.toEqual({ sent: 2, left: 0 })
    expect(store.size).toBe(0)

    const sentIds = rpc.mock.calls.map(
      (call) => (call[1] as { p_client_request_id: string }).p_client_request_id,
    )
    expect(sentIds).toEqual(['one', 'two'])
  })

  it('sends the same request id it wrote down, which is what stops double points', async () => {
    // check_in és idempotent amb aquest id. Generar-ne un de nou al reenviament
    // convertiria una arribada en dues, i el soci veuria els punts dos cops sense
    // res a l'app que ho expliqui.
    rpc.mockResolvedValue({ data: null, error: { message: 'network', code: '' } })
    await expect(scan(request('stable'))).rejects.toBeDefined()

    rpc.mockReset()
    rpc.mockResolvedValue({ data: { status: 'ok' }, error: null })
    await flushQueue()

    expect(rpc).toHaveBeenCalledWith(
      'check_in',
      expect.objectContaining({ p_client_request_id: 'stable', p_qr_token: TOKEN }),
    )
  })

  it('stops at the first refusal instead of hammering a dead connection', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'network', code: '' } })
    await expect(scan(request('one'))).rejects.toBeDefined()
    await expect(scan(request('two'))).rejects.toBeDefined()

    rpc.mockReset()
    rpc
      .mockResolvedValueOnce({ data: { status: 'ok' }, error: null })
      .mockResolvedValue({ data: null, error: { message: 'network', code: '' } })

    await expect(flushQueue()).resolves.toEqual({ sent: 1, left: 1 })
    expect(rpc).toHaveBeenCalledTimes(2)
  })

  it('runs one flush at a time, and a second caller shares the first run', async () => {
    // El temporitzador, l'esdeveniment `online` i les dues pantalles el criden tots.
    // Dues execucions sobre la mateixa instantània enviaven cada entrada dos cops.
    store.set('one', { ...request('one'), at: 1, tries: 0 })
    store.set('two', { ...request('two'), at: 2, tries: 0 })
    rpc.mockResolvedValue({ data: { status: 'ok' }, error: null })

    const first = flushQueue()
    const second = flushQueue()

    expect(second).toBe(first)
    await expect(first).resolves.toEqual({ sent: 2, left: 0 })
    expect(rpc).toHaveBeenCalledTimes(2)

    // I queda lliure un cop acabada.
    store.set('three', { ...request('three'), at: 3, tries: 0 })
    await expect(flushQueue()).resolves.toEqual({ sent: 1, left: 0 })
  })
})

describe('a scan the phone could not write down', () => {
  it('is sent all the same, and a landed answer is an answer like any other', async () => {
    disk.refuses = true
    rpc.mockResolvedValue({ data: { status: 'ok', nombre: 'Alfa' }, error: null })

    await expect(scan(request('d1'))).resolves.toMatchObject({ status: 'ok' })
    expect(rpc).toHaveBeenCalledWith(
      'check_in',
      expect.objectContaining({ p_client_request_id: 'd1' }),
    )
  })

  it('says it was not saved when it did not get through either, never "queued"', async () => {
    disk.refuses = true
    rpc.mockResolvedValue({ data: null, error: { message: 'network', code: '' } })
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const req = request('d2')

    const cause = await scan(req).catch((error: unknown) => error)
    expect(cause).toBeInstanceOf(NotSaved)

    const outcome = outcomeFromFailure(req, cause)
    expect(outcome.kind).toBe('unsaved')
    expect(presentationOf(outcome).messageKey).toBe('scanner.notSaved')
    expect(presentationOf(outcome).actionKey).toBe('scanner.action.notSaved')
    // No hi ha res a desfer: cap fila enlloc.
    expect(undoTargetOf(outcome)).toBeNull()
  })

  it('is not saved after a timeout either, even though one that was saved is "queued"', async () => {
    vi.useFakeTimers()
    disk.refuses = true
    rpc.mockReturnValue(new Promise<never>(() => undefined))
    const req = request('d3')

    const caught = scan(req).catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(DOOR_TIMEOUT_MS)

    expect(outcomeFromFailure(req, await caught).kind).toBe('unsaved')
  })
})

describe('a scan the server refuses for good', () => {
  const refusal = {
    data: null,
    error: { message: 'invalid input syntax for type uuid', code: '22P02' },
  }

  it('is not left in the queue, and the card does not say it goes on its own', async () => {
    rpc.mockResolvedValue(refusal)
    const req = request('r1')

    const cause = await scan(req).catch((error: unknown) => error)
    expect(store.has('r1')).toBe(false)

    const outcome = outcomeFromFailure(req, cause)
    expect(outcome).toMatchObject({ kind: 'failed', refused: true })
    expect(presentationOf(outcome).actionKey).toBe('scanner.action.refused')
    expect(undoTargetOf(outcome)).toBeNull()
  })

  it('does not hold up the queue behind it when it is first in line', async () => {
    store.set('bad', { ...request('bad'), at: 1, tries: 0 })
    store.set('good', { ...request('good'), at: 2, tries: 0 })
    rpc.mockImplementation((_name: string, args: { p_client_request_id: string }) =>
      Promise.resolve(
        args.p_client_request_id === 'bad' ? refusal : { data: { status: 'ok' }, error: null },
      ),
    )

    await expect(flushQueue()).resolves.toEqual({ sent: 1, left: 0 })
    expect(store.has('good')).toBe(false)
    expect(store.get('bad')).toMatchObject({ held: { kind: 'refused', code: '22P02' } })

    // Es posa a part, perquè la següent execució no ho torni a demanar.
    rpc.mockClear()
    await expect(flushQueue()).resolves.toEqual({ sent: 0, left: 0 })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('is sent again, after the flush already running, when somebody asks', async () => {
    store.set('bad', {
      ...request('bad'),
      at: 1,
      tries: 0,
      held: { kind: 'refused', code: '22P02' },
    })
    store.set('slow', { ...request('slow'), at: 2, tries: 0 })
    let finish!: (value: unknown) => void
    rpc.mockImplementation((_name: string, args: { p_client_request_id: string }) =>
      args.p_client_request_id === 'slow'
        ? new Promise((resolve) => {
            finish = resolve
          })
        : Promise.resolve({ data: { status: 'ok' }, error: null }),
    )

    const running = flushQueue()
    await new Promise((resolve) => setTimeout(resolve, 0))
    const retried = resendHeld()
    finish({ data: { status: 'ok' }, error: null })
    await running

    // L'execució en curs va llegir la seva llista abans que la marca es treiés; el
    // reintent espera que acabi i després fa la seva, que és la que envia `bad`.
    await expect(retried).resolves.toEqual({ sent: 1, left: 0 })
    expect(store.size).toBe(0)
  })
})

describe('a refusal that is about whoever sent it, not the scan', () => {
  // `check_in` aixeca 42501 des de `is_admin()`: una sessió que ha caducat i ha
  // sortit com a `anon`, o un rol de junta que s'ha retirat. Mai no és sobre
  // l'escaneig.
  const notJunta = { data: null, error: { message: 'nomes junta', code: '42501' } }

  it('leaves the flush to try again, instead of setting good scans aside', async () => {
    store.set('one', { ...request('one'), at: 1, tries: 0 })
    store.set('two', { ...request('two'), at: 2, tries: 0 })
    rpc.mockResolvedValue(notJunta)

    await expect(flushQueue()).resolves.toEqual({ sent: 0, left: 2 })
    expect(store.get('one')).toMatchObject({ tries: 1 })
    expect(store.get('one')).not.toHaveProperty('held')
    expect(rpc).toHaveBeenCalledTimes(1)

    // La sessió torna, i tots dos se'n van.
    rpc.mockReset()
    rpc.mockResolvedValue({ data: { status: 'ok' }, error: null })
    await expect(flushQueue()).resolves.toEqual({ sent: 2, left: 0 })
    expect(store.size).toBe(0)
  })

  it('keeps a live scan in the queue rather than dropping it', async () => {
    rpc.mockResolvedValue(notJunta)
    const req = request('n1')

    const cause = await scan(req).catch((error: unknown) => error)

    expect(store.get('n1')).toMatchObject({ tries: 1 })
    expect(outcomeFromFailure(req, cause)).not.toHaveProperty('refused')
  })
})

describe('an answer from a flush that asks somebody to act', () => {
  it('goes out again when it was about the event, not the scan', async () => {
    // Desactivat deu minuts per error: tot el que es va buidar mentrestant va tornar
    // com `event_not_open`, i la junta ha de poder tornar-ho a enviar.
    store.set('closed', { ...request('closed'), at: 1, tries: 0 })
    store.set('stranger', { ...request('stranger'), at: 2, tries: 0 })
    rpc.mockImplementation((_name: string, args: { p_client_request_id: string }) =>
      Promise.resolve({
        data: { status: args.p_client_request_id === 'closed' ? 'event_not_open' : 'not_a_member' },
        error: null,
      }),
    )
    await flushQueue()
    expect(store.get('closed')).toMatchObject({ held: { status: 'event_not_open' } })

    rpc.mockReset()
    rpc.mockResolvedValue({ data: { status: 'ok' }, error: null })
    await expect(resendHeld()).resolves.toEqual({ sent: 1, left: 0 })

    // Només aquell: la resposta d'un desconegut només es repetiria.
    expect([...store.keys()]).toEqual(['stranger'])
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it('is kept with its status and name, and not sent again', async () => {
    store.set('stranger', { ...request('stranger'), at: 1, tries: 0 })
    store.set('dup', { ...request('dup'), at: 2, tries: 0 })
    store.set('fine', { ...request('fine'), at: 3, tries: 0 })
    const answers: Record<string, unknown> = {
      stranger: { status: 'member_inactive', nombre: 'Persona Inventada' },
      dup: { status: 'already_checked_in', nombre: 'Alfa' },
      fine: { status: 'ok', nombre: 'Beta' },
    }
    rpc.mockImplementation((_name: string, args: { p_client_request_id: string }) =>
      Promise.resolve({ data: answers[args.p_client_request_id], error: null }),
    )

    await expect(flushQueue()).resolves.toEqual({ sent: 3, left: 0 })
    expect([...store.keys()]).toEqual(['stranger'])
    expect(store.get('stranger')).toMatchObject({
      held: { kind: 'answered', status: 'member_inactive', nombre: 'Persona Inventada' },
    })

    rpc.mockClear()
    await flushQueue()
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('a check-in that never answers', () => {
  // La petició surt i no torna res, ni resposta ni fallada. Sense límit la
  // targeta mai no apareix i la persona que hi ha davant del mòbil es queda
  // esperant.
  const hanging = () => new Promise<never>(() => undefined)

  it('stops waiting at the limit and leaves the scan in the queue', async () => {
    vi.useFakeTimers()
    rpc.mockReturnValue(hanging())

    const settled = expect(scan(request('h1'))).rejects.toBeInstanceOf(DoorTimeout)
    await vi.advanceTimersByTimeAsync(DOOR_TIMEOUT_MS)
    await settled

    expect(store.get('h1')).toMatchObject({ clientRequestId: 'h1', tries: 1 })
  })

  it('does not give up on an answer that is only slow', async () => {
    vi.useFakeTimers()
    rpc.mockReturnValue(
      new Promise((resolve) => {
        setTimeout(() => {
          resolve({ data: { status: 'ok' }, error: null })
        }, DOOR_TIMEOUT_MS - 1_000)
      }),
    )

    const settled = expect(scan(request('slow'))).resolves.toMatchObject({ status: 'ok' })
    await vi.advanceTimersByTimeAsync(DOOR_TIMEOUT_MS)
    await settled

    expect(store.size).toBe(0)
    // Netejat amb la resposta, així que res no s'avorta després del fet.
    expect(vi.getTimerCount()).toBe(0)
  })

  it('is drawn as queued even though the browser says there is signal', async () => {
    // Una xarxa saturada continua sent una xarxa: `navigator.onLine` segueix sent
    // cert, així que no pot ser el que decideixi aquest cas.
    vi.useFakeTimers()
    rpc.mockReturnValue(hanging())
    const req = request('h2')

    const caught = scan(req).catch((cause: unknown) => cause)
    await vi.advanceTimersByTimeAsync(DOOR_TIMEOUT_MS)
    const outcome = outcomeFromFailure(req, await caught)

    expect(navigator.onLine).toBe(true)
    expect(outcome.kind).toBe('queued')
    expect(presentationOf(outcome).messageKey).toBe('scanner.unchecked')
  })

  it('goes out once more, with the same id, when the flush comes round', async () => {
    vi.useFakeTimers()
    rpc.mockReturnValue(hanging())
    const caught = scan(request('h3')).catch(() => undefined)
    await vi.advanceTimersByTimeAsync(DOOR_TIMEOUT_MS)
    await caught

    vi.useRealTimers()
    rpc.mockReset()
    rpc.mockResolvedValue({ data: { status: 'ok', replayed: true }, error: null })

    await expect(flushQueue()).resolves.toEqual({ sent: 1, left: 0 })
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith(
      'check_in',
      expect.objectContaining({ p_client_request_id: 'h3' }),
    )
    expect(store.size).toBe(0)
  })

  it('is undone on both sides when it was a name, because it may have landed', () => {
    // A diferència d'un escaneig que mai no va sortir, aquest sí. Esborrar només
    // l'entrada de la cua diria que la persona ja no hi és, però la seva fila
    // continua al servidor.
    const USER = '00000000-0000-4000-8000-0000000000a2'
    const req = { clientRequestId: 'h4', eventId: EVENT, qrToken: null, userId: USER }

    expect(undoTargetOf(outcomeFromFailure(req, new DoorTimeout()))).toEqual({
      kind: 'unsure',
      clientRequestId: 'h4',
      eventId: EVENT,
      userId: USER,
    })
  })

  it('still undoes a scan that never left by dropping it alone', () => {
    const req = { clientRequestId: 'h5', eventId: EVENT, qrToken: null, userId: 'u' }
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)

    expect(undoTargetOf(outcomeFromFailure(req, new Error('offline')))).toEqual({
      kind: 'queued',
      clientRequestId: 'h5',
    })
  })

  it('offers no undo for a QR that left and never answered', () => {
    // Vist a la porta en proves: la fila havia arribat, la resposta no, i «Desfés»
    // hauria esborrat l'entrada de la cua i hauria dit que el fitxatge no va
    // arribar, amb la persona encara fitxada. Un QR només es converteix en un nom
    // dins de `check_in`, així que no hi ha ningú a qui treure des d'aquí.
    expect(undoTargetOf(outcomeFromFailure(request('h6'), new DoorTimeout()))).toBeNull()
  })
})

describe('awarding points to several people', () => {
  it('keeps the ones that went through when one fails', async () => {
    // Quatre persones van portar els altaveus. Si la tercera crida falla, les dues
    // primeres conserven els punts: award_points és la unitat auditada, i tornar
    // a executar tot el lot duplicaria el que ja havia arribat.
    rpc
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'boom', code: '' } })

    await expect(awardPoints(['a', 'b', 'c', 'd'], EVENT, 'montaje', 20)).rejects.toBeDefined()
    expect(rpc).toHaveBeenCalledTimes(3)
  })
})

describe('taking a scan back', () => {
  const USER = '00000000-0000-4000-8000-0000000000a1'

  function sent(status: CheckInStatus, id = 'r1') {
    return {
      kind: 'sent',
      request: { clientRequestId: id, eventId: EVENT, qrToken: TOKEN, userId: null },
      result: { status, user_id: USER, nombre: 'Alfa' },
    } as const
  }

  it('undoes a landed scan against the server and leaves the queue alone', async () => {
    const target = undoTargetOf(sent('ok'))
    expect(target).toEqual({ kind: 'row', eventId: EVENT, userId: USER })

    rpc.mockResolvedValue({ data: null, error: null })
    await undo(target!)

    expect(rpc).toHaveBeenCalledWith('admin_undo_checkin', {
      p_event_id: EVENT,
      p_user_id: USER,
    })
  })

  it('refuses to undo a scan that changed nothing', () => {
    // El perillós. `already_checked_in` vol dir que el fitxatge d'una altra persona
    // és l'únic que hi ha per desfer, i el botó diria que desfà el toc que s'acaba
    // de fer.
    expect(undoTargetOf(sent('already_checked_in'))).toBeNull()
    expect(undoTargetOf(sent('not_a_member'))).toBeNull()
    expect(undoTargetOf(sent('member_inactive'))).toBeNull()
    expect(undoTargetOf(sent('event_not_open'))).toBeNull()
  })

  it('undoes a queued scan by dropping it, without asking the server', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'offline', code: '' } })
    await expect(scan(request('q1'))).rejects.toBeDefined()
    expect(store.has('q1')).toBe(true)

    const outcome = {
      kind: 'queued',
      request: { clientRequestId: 'q1', eventId: EVENT, qrToken: TOKEN, userId: null },
    } as const
    rpc.mockReset()

    await undo(undoTargetOf(outcome)!)

    expect(store.has('q1')).toBe(false)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('does both when a manual entry was sent and never answered', async () => {
    // `scan` deixa una fallada en cua a propòsit i el buidatge ho reintenta cada
    // vint segons, així que quan algú arriba a desfer, la fila pot existir de
    // tota manera. Només un nom tocat a la llista pot comprovar-ho; un QR mai no
    // es resol a una persona fora de `check_in`.
    const outcome = {
      kind: 'failed',
      request: { clientRequestId: 'f1', eventId: EVENT, qrToken: null, userId: USER },
    } as const
    const target = undoTargetOf(outcome)
    expect(target).toMatchObject({ kind: 'unsure', clientRequestId: 'f1', userId: USER })

    store.set('f1', outcome.request)
    rpc.mockResolvedValue({ data: null, error: null })
    await undo(target!)

    expect(store.has('f1')).toBe(false)
    expect(rpc).toHaveBeenCalledWith('admin_undo_checkin', {
      p_event_id: EVENT,
      p_user_id: USER,
    })
  })

  it('treats "nobody was checked in" as success for a scan it was unsure about', async () => {
    // P0002 és la RPC dient que mai no va arribar, que és la bona resposta aquí:
    // l'entrada de la cua que acabem d'esborrar era tota la feina.
    const target = {
      kind: 'unsure',
      clientRequestId: 'f2',
      eventId: EVENT,
      userId: USER,
    } as const
    rpc.mockResolvedValue({ data: null, error: { message: 'no fitxat', code: 'P0002' } })

    await expect(undo(target)).resolves.toBeUndefined()
  })

  it('still reports a refusal, so nobody is told a check-in is gone when it is not', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'nomes junta', code: '42501' } })

    await expect(undo({ kind: 'row', eventId: EVENT, userId: USER })).rejects.toBeDefined()
  })
})

describe('what a queued scan becomes when the flush answers', () => {
  const queued = { kind: 'queued', request: request('q') } as const

  it('is the answer, for the same request', () => {
    const result = { status: 'ok', nombre: 'Alfa' } as const
    expect(settleOutcome(queued, { clientRequestId: 'q', result })).toEqual({
      kind: 'sent',
      request: queued.request,
      result,
    })
  })

  it('is a refusal when the server said no for good', () => {
    expect(settleOutcome(queued, { clientRequestId: 'q', refused: true })).toEqual({
      kind: 'failed',
      request: queued.request,
      refused: true,
    })
  })

  it('leaves alone an outcome of another scan', () => {
    const answer = { clientRequestId: 'other', result: { status: 'ok' } } as const
    expect(settleOutcome(queued, answer)).toBe(queued)
  })
})

describe('desfer el que encara és a la cua', () => {
  const USER = '00000000-0000-4000-8000-0000000000a1'
  const cue = (id: string) => ({ kind: 'queued', clientRequestId: id }) as const
  const row = (id: string, tries: number, userId: string | null = null) => {
    store.set(id, {
      ...request(id),
      qrToken: userId === null ? TOKEN : null,
      userId,
      at: 1,
      tries,
    })
  }

  it('també pinta el que s’havia quedat sense resposta per un tall', () => {
    const failed = { kind: 'failed', request: request('s1') } as const
    expect(settleOutcome(failed, { clientRequestId: 's1', result: { status: 'ok' } }).kind).toBe(
      'sent',
    )
    expect(undoTargetOf(failed)).toBeNull()
  })

  it('si ja no hi és, no diu que no s’havia enviat', async () => {
    await expect(undo(cue('gone'))).rejects.toMatchObject({ name: 'MaybeSent' })
  })

  it('un QR reintentat amb xarxa pot haver arribat', async () => {
    row('u2', 2)
    await expect(undo(cue('u2'))).rejects.toMatchObject({ name: 'MaybeSent' })
    expect(store.has('u2')).toBe(false)
  })

  it('un nom reintentat es desfà també al servidor', async () => {
    row('u3', 2, USER)
    rpc.mockResolvedValue({ data: null, error: null })
    await expect(undo(cue('u3'))).resolves.toBe('undone')
    expect(rpc).toHaveBeenCalledWith('admin_undo_checkin', expect.anything())
  })

  it('espera el buidatge que l’està enviant i desfà de debò', async () => {
    row('u4', 1)
    let answer: (value: unknown) => void = () => undefined
    rpc.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    const drain = flushQueue()
    await vi.waitFor(() => {
      expect(rpc).toHaveBeenCalledTimes(1)
    })
    rpc.mockResolvedValue({ data: null, error: null })
    const taken = undo(cue('u4'))
    answer({ data: { status: 'ok', user_id: USER }, error: null })

    await expect(taken).resolves.toBe('undone')
    await drain
    expect(rpc).toHaveBeenLastCalledWith('admin_undo_checkin', {
      p_event_id: EVENT,
      p_user_id: USER,
    })
  })

  it('el que s’ha desfet no surt amb un buidatge que ja l’havia llegit', async () => {
    row('u5', 1)
    row('u6', 1)
    let answer: (value: unknown) => void = () => undefined
    rpc.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    const drain = flushQueue()
    await vi.waitFor(() => {
      expect(rpc).toHaveBeenCalledTimes(1)
    })
    await undo(cue('u6'))
    answer({ data: { status: 'ok' }, error: null })
    await drain

    expect(rpc).toHaveBeenCalledTimes(1)
  })
})
