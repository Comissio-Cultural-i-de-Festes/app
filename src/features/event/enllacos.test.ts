import { expect, it } from 'vitest'

import { trossos } from './enllacos'

const enllacos = (text: string) =>
  trossos(text)
    .filter((t) => t.enllac)
    .map((t) => t.text)

it('troba l’adreça i en deixa fora la puntuació de la frase', () => {
  expect(enllacos('Apunta’t a https://exemple.test/a?b=1. Ens hi veiem')).toEqual([
    'https://exemple.test/a?b=1',
  ])
  expect(enllacos('(mapa: https://exemple.test/x_(y))')).toEqual(['https://exemple.test/x_(y)'])
})

it('no perd cap lletra', () => {
  const text = 'Dos: https://a.test/1, https://b.test/2!\nFi'
  expect(
    trossos(text)
      .map((t) => t.text)
      .join(''),
  ).toBe(text)
})

it('només https: res més no es pot tocar', () => {
  expect(enllacos('javascript:alert(1) http://a.test data:text/html,x https://')).toEqual([])
  expect(trossos('sense enllaços')).toEqual([{ text: 'sense enllaços', enllac: false }])
})
