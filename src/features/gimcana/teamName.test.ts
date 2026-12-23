import { describe, expect, it } from 'vitest'

import { teamName } from './teamName'

/**
 * El nom d'un equip en cada procedència. Ja ha fallat: la pantalla de validar pintava «Equip 1» a
 * totes les fotos.
 */

const t = ((clau: string, opcions?: { readonly n?: number }): string =>
  opcions?.n === undefined ? clau : `${clau}:${String(opcions.n)}`) as never

describe('teamName', () => {
  // Val el número de la fila, passi l'índex que passi.
  it('el número és el de l’equip i no la posició a la llista', () => {
    expect(teamName({ nom: null, escola: null, ordre: 3 }, 0, t)).toBe('gimcana.teamNumber:3')
    expect(teamName({ nom: null, escola: null, ordre: 2 }, 0, t)).toBe('gimcana.teamNumber:2')
  })

  it('i el nom, si n’hi ha, segueix guanyant al número', () => {
    expect(teamName({ nom: 'Els Llops', escola: null, ordre: 2 }, 0, t)).toBe('Els Llops')
  })

  it("en mode escoles guanya l'escola, encara que hi hagi nom", () => {
    expect(teamName({ nom: 'Els cracks', escola: 'politecnica' }, 0, t)).toBe(
      'escolaShort.politecnica',
    )
  })

  it('sense escola val el nom que hi va posar la junta', () => {
    expect(teamName({ nom: 'Els cracks', escola: null }, 3, t)).toBe('Els cracks')
  })

  // El sorteig crea els equips amb `nom` a NULL: llavors el número és l'únic
  // nom que tenen, i ve de `ordre`, que compta des d'1.
  it("sense escola i sense nom, el número, i compta des d'1", () => {
    expect(teamName({ nom: null, escola: null }, 0, t)).toBe('gimcana.teamNumber:1')
    expect(teamName({ nom: null, escola: null }, 2, t)).toBe('gimcana.teamNumber:3')
  })

  it('un nom buit compta com a no tenir-ne', () => {
    expect(teamName({ nom: '', escola: null }, 1, t)).toBe('gimcana.teamNumber:2')
  })
})
