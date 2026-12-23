import { expect, it } from 'vitest'

import { faltaTornar } from './faltaTornar'

const starts_at = '2026-10-16T18:00:00Z'

it('l’endemà del final encara es pot buscar cotxe; al cap de dos dies, no', () => {
  const event = { starts_at, ends_at: '2026-10-18T14:00:00Z' }
  expect(faltaTornar(event, new Date('2026-10-18T20:00:00Z'))).toBe(true)
  expect(faltaTornar(event, new Date('2026-10-20T20:00:00Z'))).toBe(false)
})

it('sense hora de final, la segona nit d’una casa rural encara compta', () => {
  const event = { starts_at, ends_at: null }
  expect(faltaTornar(event, new Date('2026-10-18T14:00:00Z'))).toBe(true)
  expect(faltaTornar(event, new Date('2026-10-20T14:00:00Z'))).toBe(false)
})
