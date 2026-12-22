import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { useNow } from './useNow'

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-24T14:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

it('avança cada minut, i dues pantalles veuen la mateixa hora', () => {
  const a = renderHook(() => useNow())
  const b = renderHook(() => useNow())
  const t0 = a.result.current
  act(() => {
    vi.advanceTimersByTime(60_000)
  })
  expect(a.result.current).toBe(t0 + 60_000)
  expect(b.result.current).toBe(a.result.current)
})

it('es posa en hora en tornar a primer pla i en tornar-la a mirar', () => {
  const a = renderHook(() => useNow())
  vi.setSystemTime(new Date('2026-12-24T22:30:00Z'))
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  expect(a.result.current).toBe(Date.parse('2026-12-24T22:30:00Z'))
  a.unmount()
  vi.setSystemTime(new Date('2026-12-25T10:00:00Z'))
  expect(renderHook(() => useNow()).result.current).toBe(Date.parse('2026-12-25T10:00:00Z'))
})
