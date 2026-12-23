import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Cadires } from './Cadires'
import { motiuDe } from './dates'
import { type Gent, Guarnit, type Mena } from './Guarnit'
import { enceses, puntsDelDia, tallDe } from './mides'

const MOBIL = { clientWidth: 390, clientHeight: 270 }

beforeEach(() => {
  for (const [clau, valor] of Object.entries(MOBIL)) {
    vi.spyOn(HTMLElement.prototype, clau as 'clientWidth', 'get').mockReturnValue(valor)
  }
})
afterEach(() => {
  vi.restoreAllMocks()
})

const TOTS: readonly Mena[] = [
  { mena: 'cordills', motiu: 'festa' },
  { mena: 'masia' },
  { mena: 'gomets', dia: '31' },
]
const obre = (com: Mena, gent: Gent | null) => render(<Guarnit com={com} gent={gent} />).container
const seves = (el: Element) => el.querySelectorAll('.peca:not(.teva)').length

describe.each(TOTS)('$mena', (com) => {
  it('mentre no se sap qui ve, o no ve ningú, no hi penja res', () => {
    expect(obre(com, null).querySelectorAll('.peca')).toHaveLength(0)
    expect(
      obre(com, { altres: 0, jo: false, places: null }).querySelectorAll('.peca'),
    ).toHaveLength(0)
  })

  it('la de qui mira hi és sempre que hi va, sigui quin sigui el nombre', () => {
    for (const altres of [0, 7, 8, 23, 24, 39, 60, 143, 400]) {
      const el = obre(com, { altres, jo: true, places: null })
      expect(el.querySelectorAll('.teva'), String(altres)).toHaveLength(1)
    }
  })

  it('és decoració: no es llegeix en veu alta', () => {
    expect(obre(com, { altres: 3, jo: true, places: null }).firstElementChild).toHaveAttribute(
      'aria-hidden',
      'true',
    )
  })
})

it('una peça per persona, i en dir que hi vas les altres no es mouen', () => {
  const com: Mena = { mena: 'cordills', motiu: 'festa' }
  const sense = obre(com, { altres: 34, jo: false, places: null })
  const amb = obre(com, { altres: 34, jo: true, places: null })
  expect(seves(sense)).toBe(34)
  const on = (el: Element) =>
    [...el.querySelectorAll('.peca:not(.teva)')].map((p) =>
      p.parentElement?.getAttribute('transform'),
    )
  expect(on(amb)).toEqual(on(sense))
})

describe('els cordills', () => {
  it.each([
    [390, 270],
    [360, 150],
    [320, 60],
    [430, 330],
  ])('a %i × %i no surten mai de la franja', (ample, alt) => {
    for (const gent of [1, 20, 60, 150, 500]) {
      const tall = tallDe(ample, alt, gent)
      if (tall === null) continue
      const { k, files } = tall
      expect(16 * k + (files - 1) * 60 * k + Math.min(24, alt * 0.13) + 44 * k).toBeLessThan(alt)
    }
  })

  it('sense lloc, cap', () => {
    expect(tallDe(320, 40, 5)).toBeNull()
  })
})

describe('les finestres', () => {
  it('quaranta places, quaranta finestres', () => {
    const plena = obre({ mena: 'masia' }, { altres: 39, jo: true, places: 40 })
    expect(plena.querySelectorAll('.peca')).toHaveLength(40)
  })

  it('amb més places que finestres, només s’omple si és ple', () => {
    expect(enceses(99, 100, 60)).toBe(60)
    expect(enceses(98, 100, 60)).toBe(59)
    expect(enceses(1, 100, 60)).toBe(1)
    expect(enceses(0, 100, 60)).toBe(0)
  })
})

it('els gomets que ja hi són no es mouen quan n’arriba un altre', () => {
  expect(puntsDelDia('24', 60).slice(0, 20)).toEqual(puntsDelDia('24', 20))
})

it('les cadires caben en tres files, i la teva és a la del davant', () => {
  const { container } = render(<Cadires gent={39} jo />)
  expect(container.querySelectorAll('.peca')).toHaveLength(40)
  expect(container.querySelectorAll('.peca.teva')).toHaveLength(1)
  expect(
    Number(container.querySelector('svg')?.getAttribute('viewBox')?.split(' ')[3]),
  ).toBeLessThan(110)
})

describe('què es penja', () => {
  it.each([
    ['2026-12-24T21:00:00Z', 'nadal'],
    ['2027-01-06T21:00:00Z', 'nadal'],
    ['2027-01-15T21:00:00Z', 'festa'],
    ['2027-02-04T21:00:00Z', 'carnestoltes'],
    ['2027-02-10T21:00:00Z', 'carnestoltes'],
    ['2027-02-12T21:00:00Z', 'festa'],
    ['2028-02-24T21:00:00Z', 'carnestoltes'],
    ['2027-04-23T18:00:00Z', 'santjordi'],
    ['2027-06-23T20:00:00Z', 'santjoan'],
    ['2027-10-31T21:00:00Z', 'castanyada'],
    ['2027-09-20T21:00:00Z', 'festa'],
  ])('el %s, %s', (dia, motiu) => {
    expect(motiuDe(new Date(dia))).toBe(motiu)
  })
})
