import { describe, expect, it } from 'vitest'

import { diaDeCartell, segellDe } from './cartell'

describe('el dia del cartell', () => {
  it('va curt i sense punts en tots tres idiomes', () => {
    const d = new Date('2026-12-24T21:00:00Z')
    expect(diaDeCartell(d, 'ca')).toBe('dj 24 des')
    expect(diaDeCartell(d, 'es')).toBe('jue 24 dic')
    expect(diaDeCartell(d, 'en')).toBe('Thu 24 Dec')
  })
})

describe('el segell', () => {
  it('la teva resposta passa davant de l’estat del pla', () => {
    expect(segellDe('si', 0)).toBe('hiVas')
    expect(segellDe('espera', 0)).toBe('cua')
    expect(segellDe(null, 0)).toBe('ple')
  })

  it('no estampa un no, ni un pla amb lloc', () => {
    expect(segellDe('no', 4)).toBeNull()
    expect(segellDe(null, 4)).toBeNull()
    expect(segellDe(null, null)).toBeNull()
  })
})
