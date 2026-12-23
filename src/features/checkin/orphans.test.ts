import { beforeEach, expect, it, vi } from 'vitest'

import type * as Queue from '@/lib/queue'

import { installFakeIndexedDb } from '../../../tests/fakeIndexedDb'

import type * as Orphans from './orphans'
import type * as Failed from './failed'

const FAILED = 'comi.checkin.failed'
let queue: typeof Queue
let orphans: typeof Orphans
let failed: typeof Failed

/** El que deixa desat l'app d'abans: ni la cua ni el refús diuen de qui són. */
beforeEach(async () => {
  vi.resetModules()
  installFakeIndexedDb()
  localStorage.clear()
  queue = await import('@/lib/queue')
  orphans = await import('./orphans')
  failed = await import('./failed')
  await queue.put(queue.HERE, { id: 'h', at: 0, tries: 0 })
  localStorage.setItem(
    FAILED,
    JSON.stringify([{ id: 'f', eventId: 'e', estat: 'lluny', metres: 900, takenAt: 1 }]),
  )
  localStorage.setItem('comi.qr.alfa', 'x')
})

it('en actualitzar l’app, un «Soc aquí» que esperava segueix sent de qui el va fer', async () => {
  queue.setQueueOwner('alfa')
  await orphans.adoptOrphans('alfa')
  await queue.dropStale()
  expect(await queue.waiting(queue.HERE)).toMatchObject([{ id: 'h', owner: 'alfa' }])
  expect(failed.failedCheckins('alfa')).toMatchObject([{ id: 'f' }])
})

it('si en aquest mòbil hi ha entrat algú més, no els hereta', async () => {
  queue.setQueueOwner('bravo')
  await orphans.adoptOrphans('bravo')
  expect(await queue.waiting(queue.HERE)).toEqual([])
  expect(failed.failedCheckins('bravo')).toEqual([])
  queue.setQueueOwner('alfa')
  expect(await queue.waiting(queue.HERE)).toEqual([])
})

it('una sessió que s’acaba sola tampoc no els deixa al següent', async () => {
  await orphans.dropOrphans()
  localStorage.removeItem('comi.qr.alfa')
  queue.setQueueOwner('bravo')
  await orphans.adoptOrphans('bravo')
  expect(await queue.waiting(queue.HERE)).toEqual([])
  expect(failed.failedCheckins('bravo')).toEqual([])
})
