import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { useFoto } from './useFoto'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})
const microtasques = () => act(() => Promise.resolve())

it('una foto de dalt penjada no deixa les altres sense demanar', async () => {
  const dalt = renderHook(() => useFoto('/dalt.webp', true))
  const altra = renderHook(() => useFoto('/altra.webp'))
  await microtasques()
  expect(altra.result.current.src).toBeUndefined()
  act(() => {
    vi.advanceTimersByTime(5_000)
  })
  expect(altra.result.current.src).toBe('/altra.webp')
  dalt.unmount()
})

it('i mentre no se sap si la de dalt en té, s’espera', async () => {
  const altra = renderHook(({ espera }) => useFoto('/altra.webp', false, espera), {
    initialProps: { espera: true },
  })
  await microtasques()
  expect(altra.result.current.src).toBeUndefined()
  altra.rerender({ espera: false })
  await microtasques()
  expect(altra.result.current.src).toBe('/altra.webp')
})
