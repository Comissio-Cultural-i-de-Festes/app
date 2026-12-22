import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

/**
 * Dues metes que només fallen en un iPhone: sense `viewport-fit=cover` no hi ha
 * safe-area, i `black-translucent` difumina la capçalera.
 */

const html = readFileSync('index.html', 'utf8')

function metaContent(name: string): string | null {
  const match = new RegExp(`<meta\\s+name="${name}"\\s+content="([^"]*)"`).exec(html)
  return match?.[1] ?? null
}

describe('the iOS standalone head', () => {
  it('asks for viewport-fit=cover, or every safe-area token is a no-op', () => {
    expect(metaContent('viewport')).toContain('viewport-fit=cover')
  })

  it('does not ask iOS to draw under the status bar', () => {
    // `default` seria una barra blanca amb glifs foscos sobre una app negra, així
    // que `black` és l'única altra opció sensata.
    expect(metaContent('apple-mobile-web-app-status-bar-style')).toBe('black')
  })
})
