import { createClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { installFakeIndexedDb } from '../../../tests/fakeIndexedDb'

/**
 * Tancar la sessió amb la biblioteca de debò i una xarxa de mentida: el que es
 * prova és justament què en fa ella quan no pot renovar el testimoni.
 */
installFakeIndexedDb()

const KEY = 'sb-prova-auth-token'
const USER = '00000000-0000-4000-8000-0000000000a1'
const network = vi.fn<typeof fetch>()

vi.mock('@/lib/supabase', () => ({
  AUTH_STORAGE_KEY: 'sb-prova-auth-token',
  rpc: vi.fn(),
  supabase: createClient('http://prova.test', 'clau', {
    auth: { storageKey: 'sb-prova-auth-token', autoRefreshToken: false },
    global: { fetch: (...args) => network(...args) },
  }),
}))

const queue = await import('@/lib/queue')
const { SIGN_OUT_PATIENCE_MS, signOutHere } = await import('./signOut')
const { supabase } = await import('@/lib/supabase')

const idea = { id: 'i', at: 0, tries: 0, userId: USER }

function openSession(expiresIn: number) {
  localStorage.setItem(
    KEY,
    JSON.stringify({
      access_token: 'a.b.c',
      refresh_token: 'r',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + expiresIn,
      user: { id: USER },
    }),
  )
}

beforeEach(async () => {
  localStorage.clear()
  network.mockReset()
  queue.setQueueOwner(USER)
  await queue.put(queue.IDEAS, idea)
  localStorage.setItem(`comi.qr.${USER}`, 'passi')
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('amb el testimoni caducat i sense resposta, la tanca igualment i ho diu a tothom', async () => {
  // `reload` no hi és a jsdom, i ho diu per la consola.
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  openSession(-60)
  network.mockReturnValue(new Promise(() => undefined))
  const events: string[] = []
  const { data } = supabase.auth.onAuthStateChange((event) => {
    events.push(event)
    if (event === 'SIGNED_OUT') queue.setQueueOwner(null)
  })

  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const closing = signOutHere(USER)
  await vi.advanceTimersByTimeAsync(SIGN_OUT_PATIENCE_MS - 100)
  // Mentre la sessió hi sigui, la feina també.
  expect(localStorage.getItem(KEY)).not.toBeNull()
  expect(await queue.count(queue.IDEAS)).toBe(1)
  await vi.advanceTimersByTimeAsync(200)
  await expect(closing).resolves.toBe(true)
  data.subscription.unsubscribe()

  expect(localStorage.getItem(KEY)).toBeNull()
  expect(events).toContain('SIGNED_OUT')
  expect(localStorage.getItem(`comi.qr.${USER}`)).toBeNull()
  queue.setQueueOwner(USER)
  expect(await queue.count(queue.IDEAS)).toBe(0)
})

it('només tanca la d’aquest mòbil', async () => {
  openSession(3600)
  network.mockResolvedValue(new Response(null, { status: 204 }))
  await expect(signOutHere(USER)).resolves.toBe(true)
  expect(network.mock.calls[0]?.[0]).toContain('/logout?scope=local')
  expect(localStorage.getItem(KEY)).toBeNull()
})
