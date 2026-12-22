import { describe, expect, it } from 'vitest'

import { CLOSES_AFTER_MS, OPENS_BEFORE_MS, checkinWindow, isOpen } from './window'

/**
 * La finestra de fitxatge, fixada a la regla que el servidor aplica de veritat.
 *
 * El comentari d'aquest mòdul diu que la regla existeix dues vegades i que les
 * dues còpies han de coincidir, i que si divergeixen el símptoma és un botó que
 * hi és i respon «tancat». No tenia cap test, i aquesta era la meitat de la
 * frase que ningú no vigilava.
 *
 * La regla al servidor, de la migració 36, citada perquè una divergència es
 * vegi aquí i no la nit d'una festa:
 *
 *   select tsrange(
 *     (e.starts_at - interval '1 hour') at time zone 'UTC',
 *     (coalesce(d.ends_at, e.starts_at + interval '6 hours') + interval '1 hour')
 *       at time zone 'UTC'
 *   )
 *
 * Se'n deriven tres coses, i les tres s'afirmen a sota: una hora a cada costat,
 * sis hores de durada assumida quan no hi ha fi, i els límits `[)` per defecte
 * de `tsrange`: inclusiu a l'inici, exclusiu al final.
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

  /**
   * El límit que importa, i la raó per la qual s'afirma dos cops.
   *
   * `tsrange` és `[)` si no se li diu el contrari, així que l'instant de
   * tancament queda FORA de la finestra al servidor. `isOpen` usa
   * `now < w.closes`, que hi coincideix. Canviar aquell caràcter per `<=`
   * donaria a l'última hora de cada festa un botó que el servidor refusa, i la
   * resta de la suite no ho notaria.
   */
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

/**
 * Horari d'estiu.
 *
 * La finestra és aritmètica sobre mil·lisegons epoch, així que una festa que
 * travessa el canvi d'octubre dura cinc hores de rellotge i sis de reals.
 * És el mateix comportament que té el servidor (fa la mateixa aritmètica
 * d'interval sobre `timestamptz`) i val la pena fixar-lo, perquè la correcció
 * òbvia de treballar en hora local faria que els dos no coincidissin.
 */
describe('across the October clock change', () => {
  it('counts real hours, not clock hours', () => {
    // Europe/Madrid passa de les 03:00 a les 02:00 el 2026-10-25.
    const w = checkinWindow('2026-10-25T00:00:00Z', '2026-10-25T04:00:00Z')

    expect(w.closes - w.opens).toBe(6 * HOUR)
    expect(isOpen(w, T('2026-10-25T01:30:00Z'))).toBe(true)
  })
})
