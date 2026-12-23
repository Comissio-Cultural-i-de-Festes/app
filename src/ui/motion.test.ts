import { afterEach, describe, expect, it, vi } from 'vitest'

import { enterScreen, exitSheet, motionAllowed, tokenMs } from './motion'

function setReducedMotion(reduce: boolean | null) {
  if (reduce === null) {
    vi.stubGlobal('matchMedia', undefined)
    return
  }
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('no-preference') ? !reduce : reduce,
  }))
}

/** Un `animate` fals que registra les crides i deixa que el test els acabi. */
function animatable() {
  const el = document.createElement('div')
  const listeners: (() => void)[] = []
  const animate = vi.fn(() => ({
    addEventListener: (_: string, fn: () => void) => listeners.push(fn),
  }))
  Object.assign(el, { animate })
  return { el, animate, finish: () => listeners.forEach((fn) => fn()) }
}

afterEach(() => {
  vi.unstubAllGlobals()
  document.documentElement.style.cssText = ''
})

describe('motionAllowed', () => {
  it('és fals sense matchMedia, com a jsdom', () => {
    setReducedMotion(null)
    expect(motionAllowed()).toBe(false)
  })

  it('segueix la preferència del sistema', () => {
    setReducedMotion(false)
    expect(motionAllowed()).toBe(true)
    setReducedMotion(true)
    expect(motionAllowed()).toBe(false)
  })
})

describe('tokenMs', () => {
  it('llegeix ms i s, i torna el valor per defecte si no hi ha token', () => {
    document.documentElement.style.setProperty('--a', '220ms')
    document.documentElement.style.setProperty('--b', '.16s')
    expect(tokenMs('--a', 0)).toBe(220)
    expect(tokenMs('--b', 0)).toBe(160)
    expect(tokenMs('--missing', 99)).toBe(99)
  })
})

describe('exitSheet', () => {
  it('tanca de seguida si no es pot animar', () => {
    setReducedMotion(false)
    const done = vi.fn()
    exitSheet(document.createElement('div'), null, done)
    expect(done).toHaveBeenCalledOnce()
  })

  it('tanca de seguida amb moviment reduït, sense animar res', () => {
    setReducedMotion(true)
    const panel = animatable()
    const done = vi.fn()
    exitSheet(panel.el, null, done)
    expect(done).toHaveBeenCalledOnce()
    expect(panel.animate).not.toHaveBeenCalled()
  })

  it('espera que el full hagi baixat, i crida done un sol cop', () => {
    setReducedMotion(false)
    const panel = animatable()
    const scrim = animatable()
    const done = vi.fn()
    exitSheet(panel.el, scrim.el, done)
    expect(done).not.toHaveBeenCalled()
    expect(scrim.animate).toHaveBeenCalledOnce()
    panel.finish()
    expect(done).toHaveBeenCalledOnce()
  })
})

describe('enterScreen', () => {
  it('no anima amb moviment reduït', () => {
    setReducedMotion(true)
    const screen = animatable()
    enterScreen(screen.el)
    expect(screen.animate).not.toHaveBeenCalled()
  })

  it('fa pujar la pantalla sense començar mai en blanc', () => {
    setReducedMotion(false)
    const screen = animatable()
    enterScreen(screen.el)
    const [frames] = screen.animate.mock.calls[0] as unknown as [{ opacity: number }[]]
    expect(frames[0]?.opacity).toBeGreaterThan(0)
    expect(frames.at(-1)?.opacity).toBe(1)
  })
})
