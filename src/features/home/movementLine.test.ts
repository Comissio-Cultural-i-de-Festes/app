import { beforeAll, describe, expect, it } from 'vitest'

import i18n from '@/i18n'
import type { Locale } from '@/i18n/locales'

import { movementLine } from './movementLine'

/**
 * La línia pulsant sota el botó d'apuntar-se.
 *
 * Contra les traduccions reals i no contra un stub, perquè el que pot anar
 * malament aquí és el text i no el codi: la primera versió deia «Bravo i Echo
 * i 2 més s'han apuntat avui», amb la conjunció dues vegades, i cap quantitat
 * de proves amb una `t` falsa no ho hauria detectat.
 */

const NAMES = ['Alfa Bravo', 'Charlie Delta', 'Echo Foxtrot', 'Golf Hotel']

async function line(locale: Locale, names: readonly string[]): Promise<string> {
  await i18n.changeLanguage(locale)
  return movementLine(names.slice(0, 2), names.length, i18n.t.bind(i18n))
}

beforeAll(async () => {
  await i18n.changeLanguage('ca')
})

describe('who signed up today', () => {
  it('agrees the verb with one person', async () => {
    expect(await line('ca', NAMES.slice(0, 1))).toBe("S'hi ha apuntat avui: Alfa")
  })

  it('joins two names with the conjunction and no count', async () => {
    expect(await line('ca', NAMES.slice(0, 2))).toBe("S'hi han apuntat avui: Alfa i Charlie")
  })

  it('uses a comma before a trailing count, not a second conjunction', async () => {
    // The bug this replaced: "Alfa i Charlie i 2 més".
    expect(await line('ca', NAMES)).toBe("S'hi han apuntat avui: Alfa, Charlie i 2 més")
  })

  it('never names more than two, however many there are', async () => {
    const many = Array.from({ length: 30 }, (_, i) => `Persona${String(i)} Cognom`)
    expect(await line('ca', many)).toBe("S'hi han apuntat avui: Persona0, Persona1 i 28 més")
  })

  it('counts the ones the server did not name', async () => {
    await i18n.changeLanguage('ca')
    const said = movementLine(['Alfa Bravo', 'Charlie Delta'], 245, i18n.t.bind(i18n))
    expect(said).toBe("S'hi han apuntat avui: Alfa, Charlie i 243 més")
  })

  it('uses first names only, because that is what everyone calls each other', async () => {
    expect(await line('ca', ['Alfa Bravo Charlie'])).toBe("S'hi ha apuntat avui: Alfa")
  })
})

describe('the same line in the other two languages', () => {
  it('agrees the verb in Spanish too', async () => {
    expect(await line('es', NAMES.slice(0, 1))).toBe('Se ha apuntado hoy: Alfa')
    expect(await line('es', NAMES)).toBe('Se han apuntado hoy: Alfa, Charlie y 2 más')
  })

  it('needs no agreement in English, and says so with the same string twice', async () => {
    expect(await line('en', NAMES.slice(0, 1))).toBe('Signed up today: Alfa')
    expect(await line('en', NAMES)).toBe('Signed up today: Alfa, Charlie and 2 more')
  })
})
