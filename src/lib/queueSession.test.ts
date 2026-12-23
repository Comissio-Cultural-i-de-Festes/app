import { expect, it, vi } from 'vitest'

const getSession = vi.fn()
vi.mock('./supabase', () => ({ supabase: { auth: { getSession: () => getSession() as unknown } } }))

const { isSessionOf } = await import('./queueSession')

it('només amb el testimoni de qui va fer la fila', async () => {
  getSession.mockResolvedValue({ data: { session: { user: { id: 'bravo' } } } })
  expect(await isSessionOf('alfa')).toBe(false)
  expect(await isSessionOf('bravo')).toBe(true)
  expect(await isSessionOf(undefined)).toBe(true)
})

it('sense sessió no s’envia res', async () => {
  getSession.mockResolvedValue({ data: { session: null } })
  expect(await isSessionOf(undefined)).toBe(false)
})
