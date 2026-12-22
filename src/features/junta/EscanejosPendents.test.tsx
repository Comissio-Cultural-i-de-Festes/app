import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'

import { installFakeIndexedDb } from '../../../tests/fakeIndexedDb'

installFakeIndexedDb()

const rpc = vi.fn<() => Promise<unknown>>()
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: () => ({ abortSignal: () => rpc() }) } }))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, o?: { count?: number }) => [key, o?.count].join(' '),
  }),
}))

const queue = await import('@/lib/queue')
const { flushQueue } = await import('@/features/door/api')
const { EscanejosPendents } = await import('./EscanejosPendents')

const scan = (id: string) => ({
  clientRequestId: id,
  eventId: 'e1',
  qrToken: null,
  userId: 'x',
  at: Date.now(),
  tries: 0,
})

beforeEach(async () => {
  for (const id of ['alfa', 'bravo']) await queue.clearAllQueues(id)
  rpc.mockReset().mockResolvedValue({ data: { status: 'ok' }, error: null })
  queue.setQueueOwner('alfa')
})

const open = () =>
  render(
    <MemoryRouter>
      <EscanejosPendents />
    </MemoryRouter>,
  )

it('compta els que va deixar algú altre, i marxa quan surten', async () => {
  await queue.enqueue(scan('a'))
  await queue.enqueue(scan('b'))
  queue.setQueueOwner('bravo')
  queue.setQueueJunta(true)
  const { container } = open()
  expect(await screen.findByText('junta.home.scans.queued 2')).toBeInTheDocument()

  // El buidatge el fa l'arrel, no aquesta pantalla.
  await act(async () => {
    await flushQueue()
  })
  expect(container).toBeEmptyDOMElement()
})

it('els apartats porten a l’escàner de la seva activitat', async () => {
  await queue.enqueue(scan('a'))
  await queue.setHeld('a', { kind: 'refused', code: '22P02' })
  open()
  expect(await screen.findByRole('link', { name: 'junta.home.scans.held 1' })).toHaveAttribute(
    'href',
    '/junta/escaner/e1',
  )
})
