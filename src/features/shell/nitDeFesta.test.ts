import { describe, expect, it } from 'vitest'

import { esNitDeFesta } from './nitDeFesta'

/** Hores de Madrid, a l'hivern: UTC+1. */
const at = (iso: string) => new Date(iso).getTime()

const festa = {
  tipo: 'fiesta',
  starts_at: '2026-12-24T21:00:00Z',
  ends_at: '2026-12-25T01:00:00Z',
} as const
const casa = {
  tipo: 'casa_rural',
  starts_at: '2026-12-26T08:00:00Z',
  ends_at: '2026-12-27T17:00:00Z',
} as const

describe('l’app fosca', () => {
  it('mentre dura la festa, i ni abans ni després', () => {
    expect(esNitDeFesta([festa], at('2026-12-24T20:59:00Z'))).toBe(false)
    expect(esNitDeFesta([festa], at('2026-12-24T21:14:00Z'))).toBe(true)
    expect(esNitDeFesta([festa], at('2026-12-25T01:00:00Z'))).toBe(false)
  })

  it('una casa rural és fosca de nit i clara de dia', () => {
    expect(esNitDeFesta([casa], at('2026-12-26T12:00:00Z'))).toBe(false)
    expect(esNitDeFesta([casa], at('2026-12-26T22:00:00Z'))).toBe(true)
    expect(esNitDeFesta([casa], at('2026-12-27T05:00:00Z'))).toBe(true)
    expect(esNitDeFesta([casa], at('2026-12-27T07:00:00Z'))).toBe(false)
  })

  it('una reunió al vespre no apaga els llums', () => {
    expect(esNitDeFesta([{ ...festa, tipo: 'reunio' }], at('2026-12-24T21:14:00Z'))).toBe(false)
  })
})
