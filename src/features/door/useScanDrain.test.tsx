import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { render, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'

import { installFakeIndexedDb } from '../../../tests/fakeIndexedDb'

/**
 * El que s'ha escanejat sense cobertura surt sol, sense cap pantalla de la
 * porta oberta: aquí no se'n munta cap, només el que hi ha a l'arrel.
 */

installFakeIndexedDb()

const rpc = vi.fn()

vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => ({ abortSignal: () => rpc(...args) as Promise<unknown> }),
  },
}))

const { clearAllQueues, enqueue, pending, setQueueOwner } = await import('@/lib/queue')
const { useScanDrain } = await import('./useScanDrain')

function Root({ junta }: { readonly junta: boolean }) {
  useScanDrain(junta)
  return null
}

const open = (junta = false) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Root junta={junta} />
    </QueryClientProvider>,
  )

const entry = {
  clientRequestId: 'a',
  eventId: '00000000-0000-4000-8000-0000000000e1',
  qrToken: null,
  userId: '00000000-0000-4000-8000-0000000000a1',
  at: 1,
  tries: 0,
}

beforeEach(async () => {
  await clearAllQueues()
  rpc.mockReset()
  rpc.mockResolvedValue({ data: { status: 'ok' }, error: null })
})

it('envia en obrir l’app el que va quedar a la cua', async () => {
  await enqueue(entry)
  open()
  await waitFor(async () => {
    expect(await pending()).toEqual([])
  })
  expect(rpc).toHaveBeenCalledOnce()
})

it('i quan torna la xarxa', async () => {
  rpc.mockRejectedValueOnce(new Error('Failed to fetch'))
  await enqueue(entry)
  open()
  await waitFor(async () => {
    expect(await pending()).toMatchObject([{ tries: 1 }])
  })
  window.dispatchEvent(new Event('online'))
  await waitFor(async () => {
    expect(await pending()).toEqual([])
  })
})

it('amb la cua buida no demana res', async () => {
  open()
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(rpc).not.toHaveBeenCalled()
})

it('el que va deixar algú de la junta surt amb una altra sessió de junta, i amb la d’un soci no', async () => {
  setQueueOwner('alfa')
  await enqueue(entry)

  setQueueOwner('soci')
  const { unmount } = open()
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(rpc).not.toHaveBeenCalled()
  unmount()

  setQueueOwner('bravo')
  open(true)
  await waitFor(() => {
    expect(rpc).toHaveBeenCalledOnce()
  })
  setQueueOwner(null)
})

it.each([
  ['/junta', 1],
  ['/junta/escaner/e1', 0],
])('en acabar refresca el que es veu, i a la porta no: %s', async (path, refetches) => {
  window.history.replaceState({}, '', path)
  const list = vi.fn(() => Promise.resolve([]))
  const client = new QueryClient()
  function Screen() {
    useQuery({ queryKey: ['llista'], queryFn: list, staleTime: Infinity })
    return null
  }
  await enqueue(entry)
  render(
    <QueryClientProvider client={client}>
      <Root junta={false} />
      <Screen />
    </QueryClientProvider>,
  )
  await waitFor(() => {
    expect(client.getQueryState(['llista'])?.isInvalidated).toBe(refetches === 0)
    expect(list).toHaveBeenCalledTimes(1 + refetches)
  })
  window.history.replaceState({}, '', '/')
})
