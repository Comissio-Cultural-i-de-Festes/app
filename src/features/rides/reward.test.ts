import { describe, expect, it } from 'vitest'

import type { PointValue } from '@/features/junta/eventFormApi'

import { rideReward } from './reward'

/**
 * La clau que ensenyen les dues pantalles de cotxes. Un `conduir` que quedi a la base o a la cau no
 * s'ha d'ensenyar.
 */

const row = (clau: string, punts: number, mena = 'motiu'): PointValue => ({
  mena,
  clau,
  punts,
  ordre: 1,
})

describe('què val oferir un cotxe', () => {
  it('és el que digui la fila de portar gent', () => {
    expect(rideReward([row('montaje', 20), row('trajo_gente', 20), row('propuso', 25)])).toBe(20)
  })

  it('i segueix la fila quan la junta la canvia, sense desplegar res', () => {
    expect(rideReward([row('trajo_gente', 35)])).toBe(35)
  })

  it('mai el de conduir, encara que la fila vella hi sigui', () => {
    expect(rideReward([row('conduir', 25), row('trajo_gente', 20)])).toBe(20)
  })

  it('i amb conduir tot sol no diu res, en comptes de dir 25', () => {
    expect(rideReward([row('conduir', 25)])).toBeNull()
  })

  it('no confon una fila d’una altra mena que es digui igual', () => {
    expect(rideReward([row('trajo_gente', 99, 'tipus_esdeveniment')])).toBeNull()
  })
})

describe('quan encara no hi ha escala', () => {
  it('sense dades torna null, i no zero', () => {
    // Sense resposta no és zero.
    expect(rideReward(undefined)).toBeNull()
  })

  it('i amb una escala buida, igual', () => {
    expect(rideReward([])).toBeNull()
  })

  it('una fila de zero punts sí que és zero, i no null', () => {
    // El zero és un valor vàlid de `point_values.punts`.
    expect(rideReward([row('trajo_gente', 0)])).toBe(0)
  })
})
