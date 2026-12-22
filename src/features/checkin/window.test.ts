import { describe, expect, it } from 'vitest'

import { CLOSES_AFTER_MS, OPENS_BEFORE_MS, checkinWindow, isOpen } from './window'

/**
 * La finestra de fitxatge ha de coincidir amb la del servidor (migració 36): una hora a
 * cada costat, 6 h sense final i `[)`.
 */

const HOUR = 3_600_000
const T = (iso: string): number => new Date(iso).getTime()

describe('checkinWindow', () => {
  it('is the same hour either side that the SQL uses', () => {
    expect(OPENS_BEFORE_MS).toBe(HOUR)
    expect(CLOSES_AFTER_MS).toBe(HOUR)
  })

  it('opens an hour before the start and closes an hour after the end', () => {
    const w = checkinWindow('2026-09-04T22:00:00Z', '2026-09-05T03:00:00Z')

    expect(w.opens).toBe(T('2026-09-04T21:00:00Z'))
    expect(w.closes).toBe(T('2026-09-05T04:00:00Z'))
  })

  it('assumes six hours when there is no end, like coalesce does', () => {
    const w = checkinWindow('2026-09-04T22:00:00Z', null)

    // 22:00 + 6 h = 04:00, i després l'hora següent.
    expect(w.closes).toBe(T('2026-09-05T05:00:00Z'))
    expect(w.closes - T('2026-09-04T22:00:00Z')).toBe(7 * HOUR)
  })

  it('reads an end before the start literally, without repairing it', () => {
    // El formulari ho pot desar (`endsBad` a EventFormScreen només avisa) i
    // l'aritmètica aleshores dona una finestra que mai no s'obre. Aquí les dues
    // hores es cancel·len exactament (22:00 - 1 h == 20:00 + 1 h), així que amb
    // límits `[)` no hi ha cap instant dins. El client ha de coincidir amb el
    // servidor, en lloc de canviar en silenci les dues dates.
    const w = checkinWindow('2026-09-04T22:00:00Z', '2026-09-04T20:00:00Z')

    expect(w.closes).toBe(w.opens)
    expect(isOpen(w, w.opens)).toBe(false)
    expect(isOpen(w, T('2026-09-04T21:30:00Z'))).toBe(false)
    expect(isOpen(w, T('2026-09-04T20:30:00Z'))).toBe(false)
  })
})

describe('isOpen', () => {
  const w = checkinWindow('2026-09-04T22:00:00Z', '2026-09-05T03:00:00Z')

  it('is shut before it opens and open once it does', () => {
    expect(isOpen(w, w.opens - 1)).toBe(false)
    expect(isOpen(w, w.opens)).toBe(true)
  })

  /** `tsrange` és `[)`: l'instant de tancament queda fora. */
  it('is open the millisecond before it closes and shut on the instant', () => {
    expect(isOpen(w, w.closes - 1)).toBe(true)
    expect(isOpen(w, w.closes)).toBe(false)
  })

  it('is shut long after', () => {
    expect(isOpen(w, w.closes + HOUR)).toBe(false)
  })

  it('is open in the middle, which is the case that must not regress', () => {
    expect(isOpen(w, T('2026-09-05T00:30:00Z'))).toBe(true)
  })
})

/** Canvi d'hora: es compta en mil·lisegons, com el servidor. */
describe('across the October clock change', () => {
  it('counts real hours, not clock hours', () => {
    // Europe/Madrid passa de les 03:00 a les 02:00 el 2026-10-25.
    const w = checkinWindow('2026-10-25T00:00:00Z', '2026-10-25T04:00:00Z')

    expect(w.closes - w.opens).toBe(6 * HOUR)
    expect(isOpen(w, T('2026-10-25T01:30:00Z'))).toBe(true)
  })
})
