import { describe, expect, it } from 'vitest'

import { byName, matchesName } from './nom'

describe('buscar per nom', () => {
  it.each(['nuria', 'vila núria', 'maria  antonia', ' Antònia '])('troba «%s»', (query) => {
    expect(matchesName('Núria Maria Antònia Vila', query)).toBe(true)
  })

  it('no troba qui no hi és', () => {
    expect(matchesName('Núria Vila', 'nuria puig')).toBe(false)
  })

  it('ordena com un llistat en català', () => {
    expect(['Òscar', 'Pau', 'Núria'].sort(byName)).toEqual(['Núria', 'Òscar', 'Pau'])
  })
})
