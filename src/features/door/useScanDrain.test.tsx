import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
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

const { clearAllQueues, enqueue, pending } = await import('@/lib/queue')
const { useScanDrain } = await import('./useScanDrain')

function Root() {
  useScanDrain()
  return null
}

const open = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Root />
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
