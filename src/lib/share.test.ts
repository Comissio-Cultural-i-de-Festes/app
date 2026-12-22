import { describe, expect, it } from 'vitest'

import { cardFilename } from './share'

describe('the name a card is saved under', () => {
  it('is a slug of the parts, with an extension', () => {
    expect(cardFilename(['Cloenda Alfa', 'diptic'])).toBe('cloenda-alfa-diptic.png')
  })

  it('loses the accents rather than the letters', () => {
    // Un títol d'esdeveniment en català passa per això a cada compartició. Treure
    // tota la paraula per un sol accent seria pitjor que treure'n només la marca.
    expect(cardFilename(['Benvinguda a la Politècnica'])).toBe('benvinguda-a-la-politecnica.png')
  })

  it('is never just an extension', () => {
    // `download=""` fa que el navegador desi el fitxer amb el nom de l'origen, que
    // és com una targeta acaba a les fotos d'algú anomenada «localhost».
    expect(cardFilename(['·', ' '])).toBe('targeta.png')
    expect(cardFilename([])).toBe('targeta.png')
  })

  it('does not run away with a long title', () => {
    const long = cardFilename(['a'.repeat(200), 'recap'])
    expect(long.length).toBeLessThanOrEqual(64)
    expect(long.endsWith('.png')).toBe(true)
  })
})
