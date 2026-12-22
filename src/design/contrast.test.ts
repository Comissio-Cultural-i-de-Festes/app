import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { type Theme, contrast, valueOf } from './themes'

/**
 * Tot el que és text es pot llegir, de dia i de nit.
 *
 * Es mesura sobre els fons on el text hi cau de debò: la paret i els tres papers
 * de sobre. Els valors es van triar amb aquests números al davant i no a ull, i
 * un to que algú aclareixi perquè «queda millor» ha de fallar aquí i no a la
 * pantalla d'algú que no hi veu tant.
 */

const css = readFileSync('src/styles/tokens.css', 'utf8')
const THEMES: readonly Theme[] = ['dia', 'nit']

const GROUNDS = ['bg-app', 'surface-1', 'surface-2', 'surface-3']
const WORDS = [
  'text-primary',
  'text-secondary',
  'text-muted',
  'text-muted-lo',
  'brand-label',
  'brand-accent',
  'link',
  'success',
  'warning',
  'unknown',
]

describe.each(THEMES)('els colors de %s', (theme) => {
  const ratio = (a: string, b: string) => contrast(valueOf(css, theme, a), valueOf(css, theme, b))

  it.each(WORDS)('%s es llegeix a tots els fons', (word) => {
    for (const ground of GROUNDS) {
      const got = ratio(word, ground)
      expect(got, `--ds-${word} sobre --ds-${ground}: ${got.toFixed(2)}`).toBeGreaterThanOrEqual(
        4.5,
      )
    }
  })

  it('el que va sobre un color ple també', () => {
    expect(ratio('text-on-brand', 'brand-cta')).toBeGreaterThanOrEqual(4.5)
    expect(ratio('badge-past-fg', 'badge-past-bg')).toBeGreaterThanOrEqual(4.5)
    for (const state of ['success', 'warning', 'unknown']) {
      expect(ratio('on-state', state), state).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('la vora d’un camp es veu', () => {
    for (const ground of GROUNDS.slice(0, 3)) {
      expect(ratio('border-input', ground), ground).toBeGreaterThanOrEqual(3)
    }
  })

  it('un veredicte es llegeix sobre el color que omple la pantalla', () => {
    for (const fill of ['success', 'warning', 'unknown', 'error', 'quiet', 'saved']) {
      expect(ratio(`fill-${fill}-fg`, `fill-${fill}`), fill).toBeGreaterThanOrEqual(4.5)
    }
  })
})
