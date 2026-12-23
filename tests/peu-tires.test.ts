import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

/**
 * El resguard es pinta dins de `.peu-tires`. Qualsevol d'aquestes propietats faria que
 * el seu `fixed` ocupés la franja de les tires i no la finestra, i jsdom no ho veu.
 */
it('el peu de les tires no encongeix els fulls que s’hi obren', () => {
  const css = readFileSync('src/styles/cartell.css', 'utf8')
  const regla = /\.peu-tires \{([^}]*)\}/.exec(css)?.[1] ?? ''
  expect(regla).toContain('position: fixed')
  expect(regla).not.toMatch(
    /^\s*(translate|transform|rotate|scale|filter|backdrop-filter|perspective|contain|container-type|will-change):/m,
  )
})
