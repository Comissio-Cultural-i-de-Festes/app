import { expect, it } from 'vitest'

import { perdues } from './perdues'

it('només avisa del que no es pot recuperar', () => {
  expect(perdues('si', 'no', 3, false)).toEqual([])
  expect(perdues('si', 'potser', null, false)).toEqual([])
  expect(perdues('potser', 'no', 0, null)).toEqual([])
  expect(perdues(null, 'no', 0, null)).toEqual([])
  expect(perdues('si', 'no', 0, false)).toEqual(['placa'])
  expect(perdues('si', 'potser', 0, true)).toEqual(['placa', 'dades'])
})

it('qui és a la cua no hi perd cap plaça, però sí les dades', () => {
  expect(perdues('espera', 'no', 0, false)).toEqual([])
  expect(perdues('espera', 'no', 0, true)).toEqual(['dades'])
  expect(perdues('sollicitat', 'potser', 4, true)).toEqual(['dades'])
})

it('si no se sap si hi ha dades, ho diu com a dubte', () => {
  expect(perdues('si', 'no', 3, null)).toEqual(['potserDades'])
})

it('el sí que ha donat la junta s’ha de tornar a demanar', () => {
  expect(perdues('si', 'no', 3, false, true)).toEqual(['aprovada'])
  expect(perdues('si', 'no', 0, false, true)).toEqual(['placa'])
  expect(perdues('sollicitat', 'no', 3, false, true)).toEqual([])
})
