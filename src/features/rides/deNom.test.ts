import { describe, expect, it } from 'vitest'

import { deNom } from './deNom'

describe('deNom', () => {
  it.each(['Oscar', 'Àlex', 'Èric', 'Hug', 'Hèctor', 'Ignasi', 'Úrsula'])('apostrofa %s', (nom) => {
    expect(deNom(nom)).toBe(`d'${nom}`)
  })

  it.each(['Lima', 'Iolanda', 'Jana'])('no apostrofa %s', (nom) => {
    expect(deNom(nom)).toBe(`de ${nom}`)
  })
})
