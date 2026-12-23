import { beforeEach, expect, it, vi } from 'vitest'

import { installFakeIndexedDb } from '../../../tests/fakeIndexedDb'

installFakeIndexedDb()

const insert = vi.fn<(row: { id: string; titol: string }) => Promise<unknown>>()
const session = vi.hoisted(() => ({ user: 'alfa' }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      insert: (row: { id: string; titol: string }) => {
        const answer = insert(row)
        return { abortSignal: () => answer }
      },
    }),
    auth: {
      getSession: () => Promise.resolve({ data: { session: { user: { id: session.user } } } }),
    },
  },
}))

const queue = await import('@/lib/queue')
const { flushIdeas, propose, queuedIdeas } = await import('./api')

const idea = (id: string, at: number, userId = 'alfa') => ({
  id,
  titol: id,
  descripcio: null,
  userId,
  at,
  tries: 0,
})
const ok = { error: null }
const refused = (code: string) => ({ error: { code, message: 'no' } })
const sent = () => insert.mock.calls.map(([row]) => row.titol)

beforeEach(async () => {
  for (const id of ['alfa', 'bravo']) await queue.clearAllQueues(id)
  insert.mockReset().mockResolvedValue(ok)
  session.user = 'alfa'
  queue.setQueueOwner('alfa')
})

it('una que el servidor refusa per com és no atura les de darrere', async () => {
  await queue.put(queue.IDEAS, idea('dolenta', 1))
  await queue.put(queue.IDEAS, idea('bona', 2))
  insert.mockResolvedValueOnce(refused('22P02'))
  expect(await flushIdeas()).toBe(1)
  expect(sent()).toEqual(['dolenta', 'bona'])
})

it('una idea vella d’algú altre, sense amo, no atura les teves ni surt amb el teu nom', async () => {
  queue.setQueueOwner(null)
  await queue.put(queue.IDEAS, idea('de l’Alfa', 1))
  queue.setQueueOwner('bravo')
  session.user = 'bravo'
  await queue.put(queue.IDEAS, idea('del Bravo', 2, 'bravo'))
  expect(await queuedIdeas()).toBe(1)
  await flushIdeas()
  expect(sent()).toEqual(['del Bravo'])
})

it('si la sessió canvia de persona a mig fer, la resta es queda', async () => {
  await queue.put(queue.IDEAS, idea('primera', 1))
  await queue.put(queue.IDEAS, idea('segona', 2))
  insert.mockImplementationOnce(() => {
    queue.setQueueOwner('bravo')
    session.user = 'bravo'
    return Promise.resolve(ok)
  })
  await flushIdeas()
  expect(sent()).toEqual(['primera'])
  queue.setQueueOwner('alfa')
  expect(await queuedIdeas()).toBe(1)
})

it('dos buidatges alhora n’envien una còpia', async () => {
  await queue.put(queue.IDEAS, idea('una', 1))
  await Promise.all([flushIdeas(), flushIdeas()])
  expect(sent()).toEqual(['una'])
})

it('un refús no es queda a la cua: el text encara és a la pantalla', async () => {
  insert.mockResolvedValue(refused('42501'))
  await expect(propose('Una idea', '', 'alfa')).rejects.toBeDefined()
  expect(await queuedIdeas()).toBe(0)
})

it('sense xarxa, sí', async () => {
  insert.mockResolvedValue(refused(''))
  await expect(propose('Una idea', '', 'alfa')).rejects.toBeDefined()
  expect(await queuedIdeas()).toBe(1)
})
