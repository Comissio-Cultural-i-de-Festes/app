import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

/**
 * El CSS sense capa guanya les utilitats de Tailwind, i no es nota si no és mirant els
 * píxels.
 */

const css = readFileSync('src/styles/base.css', 'utf8')

/**
 * Treu els comentaris i retorna els preludis de les at-rules al nivell de
 * niuament 0.
 */
function topLevelBlocks(source: string): string[] {
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, '')
  const blocks: string[] = []
  let depth = 0
  let start = 0

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (ch === '{') {
      if (depth === 0) blocks.push(clean.slice(start, i).trim())
      depth++
    } else if (ch === '}') {
      depth--
      if (depth === 0) start = i + 1
    }
  }
  return blocks
}

describe('base.css cascade layers', () => {
  it('opens no rule outside a layer, so utilities can still win', () => {
    const stray = topLevelBlocks(css).filter((prelude) => !prelude.startsWith('@'))

    expect(
      stray,
      'These rules sit outside a cascade layer and therefore beat every ' +
        'Tailwind utility, whatever the specificity:\n  ' +
        stray.join('\n  '),
    ).toEqual([])
  })

  it('puts element resets in base and shared classes in components', () => {
    expect(css).toMatch(/@layer base\s*\{/)
    expect(css).toMatch(/@layer components\s*\{/)

    // El reset més probable de desfer una utilitat: `font` és una abreviatura, així
    // que reinicia família, mida, pes i interlínia d'una tirada.
    const baseBlock = css.slice(css.indexOf('@layer base'), css.indexOf('@layer components'))
    expect(baseBlock).toContain('font: inherit')
  })

  it('leaves the reduced-motion override unlayered on purpose', () => {
    // Tot és `!important`, i un `!important` sense capa guanya a un amb capa.
    // Qui ha demanat al seu mòbil que deixi d'animar coses hauria de guanyar a
    // qualsevol cosa que declari l'app.
    const preludes = topLevelBlocks(css)
    expect(preludes).toContain('@media (prefers-reduced-motion: reduce)')
  })
})
