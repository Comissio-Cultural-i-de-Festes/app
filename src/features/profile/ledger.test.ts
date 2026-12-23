import { describe, expect, it } from 'vitest'

import { puntsColor } from './ledger'

/** `manual` i `avis` poden deixar un total negatiu, que no pot sortir en verd. */
describe('el color d’un import del llibre major', () => {
  it('suma en verd', () => {
    expect(puntsColor(20)).toBe('text-success')
  })

  it('resta en ambre, que és el destructiu d’aquest repositori', () => {
    expect(puntsColor(-20)).toBe('text-[var(--ds-warning)]')
  })

  it('un motiu compensat a zero no és una pèrdua', () => {
    expect(puntsColor(0)).toBe('text-success')
  })

  it('no fa servir mai el to de marca per a un estat', () => {
    expect([puntsColor(5), puntsColor(-5)].join(' ')).not.toMatch(/brand/)
  })
})
