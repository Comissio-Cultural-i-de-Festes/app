import { describe, expect, it } from 'vitest'

import {
  daysUntil,
  formatHores,
  formatOrdinal,
  formatSigned,
  formatTime,
  horesParts,
  zonedDayStart,
} from './format'

/**
 * Són els que tenen una opinió. La resta de format.ts és Intl amb la zona
 * horària de l'associació fixada, i no hi ha res a afirmar que no sigui en
 * realitat una prova d'Intl.
 */

describe('the time of day', () => {
  it('is 24-hour in all three, for «a les {{hora}}»', () => {
    // 20:40 UTC són les 21:40 a Madrid al novembre.
    const nit = new Date('2026-11-27T20:40:00Z')
    expect(formatTime(nit, 'ca')).toBe('21:40')
    expect(formatTime(nit, 'es')).toBe('21:40')
    expect(formatTime(nit, 'en')).toBe('21:40')
    expect(formatTime(new Date('2026-11-28T01:05:00Z'), 'ca')).toBe('02:05')
  })
})

describe('ordinals', () => {
  it('uses the four Catalan abbreviations and -è for the rest', () => {
    expect(formatOrdinal(1, 'ca')).toBe('1r')
    expect(formatOrdinal(2, 'ca')).toBe('2n')
    expect(formatOrdinal(3, 'ca')).toBe('3r')
    expect(formatOrdinal(4, 'ca')).toBe('4t')
    expect(formatOrdinal(5, 'ca')).toBe('5è')
    expect(formatOrdinal(12, 'ca')).toBe('12è')
    expect(formatOrdinal(21, 'ca')).toBe('21è')
  })

  it('makes the Catalan feminine -a throughout', () => {
    // «La Politècnica va 2a». El masculí «2n» aquí seria el tipus d'error que fa
    // que una app sembli traduïda en lloc d'escrita.
    expect(formatOrdinal(1, 'ca', 'f')).toBe('1a')
    expect(formatOrdinal(2, 'ca', 'f')).toBe('2a')
    expect(formatOrdinal(5, 'ca', 'f')).toBe('5a')
  })

  it('marks gender in Spanish too', () => {
    expect(formatOrdinal(2, 'es')).toBe('2.º')
    expect(formatOrdinal(2, 'es', 'f')).toBe('2.ª')
  })

  it('gets the English teens right, which is where every naive version breaks', () => {
    expect(formatOrdinal(1, 'en')).toBe('1st')
    expect(formatOrdinal(2, 'en')).toBe('2nd')
    expect(formatOrdinal(3, 'en')).toBe('3rd')
    expect(formatOrdinal(4, 'en')).toBe('4th')
    expect(formatOrdinal(11, 'en')).toBe('11th')
    expect(formatOrdinal(12, 'en')).toBe('12th')
    expect(formatOrdinal(13, 'en')).toBe('13th')
    expect(formatOrdinal(21, 'en')).toBe('21st')
    expect(formatOrdinal(112, 'en')).toBe('112th')
  })
})

describe('how many sleeps away', () => {
  // Europe/Madrid, així que un timestamp UTC tard al vespre ja és el dia
  // següent a l'hora local a l'estiu. Aquesta és tota la raó perquè el càlcul
  // no resti simplement dos timestamps.
  const friday = new Date('2026-09-25T19:00:00Z')

  it('is zero on the day itself, whatever the hour', () => {
    expect(daysUntil(friday, new Date('2026-09-25T05:00:00Z'))).toBe(0)
    expect(daysUntil(friday, new Date('2026-09-25T21:30:00Z'))).toBe(0)
  })

  it('is one the evening before, not zero', () => {
    // 23:30 UTC del dia 24 ja són les 01:30 del dia 25 a Madrid, així que una
    // diferència ingènua en hores diria que un esdeveniment de l'endemà al vespre
    // és «avui».
    expect(daysUntil(friday, new Date('2026-09-24T09:00:00Z'))).toBe(1)
  })

  it('counts whole local days, not twenty-four hour blocks', () => {
    expect(daysUntil(friday, new Date('2026-09-20T09:00:00Z'))).toBe(5)
  })

  it('counts from the local day, so late-night UTC has already rolled over', () => {
    // 23:00 UTC del dia 20 són les 01:00 del dia 21 a Madrid, així que hi ha quatre
    // dormides fins divendres i no cinc. Qui obre l'app a la una de la matinada
    // ja és a demà, i el compte enrere ha de coincidir amb ell.
    expect(daysUntil(friday, new Date('2026-09-20T23:00:00Z'))).toBe(4)
  })

  it('goes negative once it has happened', () => {
    expect(daysUntil(friday, new Date('2026-09-26T10:00:00Z'))).toBe(-1)
  })

  it('puts a late-night event on the day it started', () => {
    // 00:30 UTC del dia 26 són les 02:30 del dia 26 a Madrid, però la festa va
    // començar el dia 25, i aquest és el dia que tothom li dirà.
    const after = new Date('2026-09-26T00:30:00Z')
    expect(zonedDayStart(after)).toBeGreaterThan(zonedDayStart(friday))
  })
})

describe('durades', () => {
  it('escriu «2 h 30», que és la forma de tota l’app', () => {
    expect(formatHores(150, 'ca')).toBe('2 h 30')
  })

  it('i sense minuts no escriu el zero', () => {
    expect(formatHores(120, 'ca')).toBe('2 h')
    expect(formatHores(60, 'ca')).toBe('1 h')
  })

  // Una columna de durades ha de quedar alineada, i «4 h 5» la trenca.
  it('posa els minuts a dues xifres', () => {
    expect(formatHores(245, 'ca')).toBe('4 h 05')
  })

  it('per sota d’una hora només diu els minuts', () => {
    expect(formatHores(45, 'ca')).toBe('45 min')
    expect(formatHores(1, 'ca')).toBe('1 min')
  })

  // El zero és un valor conegut i es diu. Un guionet voldria dir «no ho sabem»,
  // que a la targeta del perfil és un altre estat i té una altra frase.
  it('i el zero és «0 h» i no un guionet', () => {
    expect(formatHores(0, 'ca')).toBe('0 h')
  })

  it('no torna mai una durada negativa', () => {
    expect(formatHores(-30, 'ca')).toBe('0 h')
  })

  // Les hores passen per Intl com tots els números de l'app: a partir de mil,
  // el separador és el de l'idioma i no el que porti el navegador.
  it('i les hores van per Intl, també quan passen de mil', () => {
    expect(formatHores(60 * 1234, 'ca')).toBe('1.234 h')
    expect(formatHores(60 * 1234, 'en')).toBe('1,234 h')
  })

  // La targeta del perfil pinta el número a un graó del display i la unitat dos
  // graons més avall, i per això li fa falta partida.
  it('i ve partida per a les xifres grans', () => {
    expect(horesParts(795, 'ca')).toEqual({ xifra: '13', unitat: 'h 15' })
    expect(horesParts(45, 'ca')).toEqual({ xifra: '45', unitat: 'min' })
  })
})

describe('números amb signe', () => {
  it('el negatiu porta el seu signe i el positiu també', () => {
    expect(formatSigned(-25, 'ca')).toBe('-25')
    expect(formatSigned(25, 'ca')).toBe('+25')
  })

  // El zero és el d'un avís posat i retirat: hi va ser i no ha costat res. Un
  // «+0» el llegiria com un guany, que és l'error que la llista evita.
  it('i el zero no en porta cap', () => {
    expect(formatSigned(0, 'ca')).toBe('0')
  })

  it('i el separador de milers és el de l’idioma', () => {
    expect(formatSigned(-1234, 'ca')).toBe('-1.234')
    expect(formatSigned(-1234, 'en')).toBe('-1,234')
  })
})
