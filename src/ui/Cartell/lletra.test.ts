import { describe, expect, it } from 'vitest'

import { ample, parteix } from './lletra'

/** Els talls es comproven pel text: és el que es veu, i el que un canvi de pesos mouria. */
const linies = (titol: string, alt?: number, maxim?: number) =>
  parteix(titol, alt, maxim).map((l) => l.text)

describe('un títol que omple el cartell', () => {
  it('parteix per on el bloc queda ple', () => {
    expect(linies('Nit de micro obert', 0.86)).toEqual(['Nit de', 'micro obert'])
    expect(linies('Quiz per equips', 1)).toHaveLength(2)
    expect(linies('Nit', 1)).toEqual(['Nit'])
  })

  it('no perd ni gira cap paraula, sigui com sigui de llarg', () => {
    for (const titol of [
      'Cap de setmana a la casa rural',
      'Festa major d’hivern amb concerts, sopar popular i correfoc',
      'Una de molt llarga que algú de la junta ha escrit sencera perquè no hi cabia res més i ja està',
    ]) {
      for (const alt of [0.4, 0.86, 1.2]) expect(linies(titol, alt).join(' ')).toBe(titol)
    }
  })

  it('respecta el màxim de línies', () => {
    expect(linies('a b c d e f g h', 2, 3).length).toBeLessThanOrEqual(3)
  })

  it('un accent fa el mateix ample que la lletra, i avisa que cal aire', () => {
    expect(ample('À')).toBe(ample('A'))
    expect(parteix('Últim tren').map((l) => l.accent)).toContain(true)
    expect(parteix('Quiz')[0]?.accent).toBe(false)
  })

  it('un emoji compta sencer, i un de compost no compta per tres', () => {
    expect(ample('🎃🎃')).toBeCloseTo(2.5)
    expect(ample('🏳️‍🌈')).toBeCloseTo(1.25)
    expect(ample('👍🏽')).toBeCloseTo(1.25)
    expect(ample('🇪🇸')).toBeCloseTo(1.25)
  })

  it('els signes fan el que fan a la lletra, i un de desconegut no es queda curt', () => {
    expect(ample('%')).toBeCloseTo(0.766)
    expect(ample('@…')).toBeCloseTo(1.468)
    expect(ample('→')).toBeGreaterThanOrEqual(0.8)
  })

  it('un títol buit no peta', () => {
    expect(linies('')).toEqual([''])
  })
})
