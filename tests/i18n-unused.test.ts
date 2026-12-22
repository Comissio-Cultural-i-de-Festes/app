import { globSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import ca from '../src/i18n/locales/ca.json' with { type: 'json' }

/**
 * Cap clau sense ús. Val el literal, el prefix dinàmic o el literal retornat; els
 * sufixos de plural es treuen.
 */

const SOURCES = globSync('src/**/*.{ts,tsx}')
const TEXT = SOURCES.map((f) => readFileSync(f, 'utf8'))

/** t(`a.b.${…}`) — totes les claus sota la part fixa són accessibles. */
const DYNAMIC_PREFIX = /\bt\(\s*`([A-Za-z0-9_.]*)\$\{/g

/** i18next guarda una clau en plural com `key_one`, `key_other`, … */
const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/

/** Buida, i ha de continuar buida. */
const KEPT_ON_PURPOSE: readonly string[] = []

function leafKeys(node: unknown, path = ''): string[] {
  if (typeof node !== 'object' || node === null) return [path]
  return Object.entries(node as Record<string, unknown>).flatMap(([k, v]) =>
    leafKeys(v, path === '' ? k : `${path}.${k}`),
  )
}

function prefixes(): string[] {
  const found = new Set<string>()
  for (const text of TEXT) {
    for (const m of text.matchAll(DYNAMIC_PREFIX)) {
      if (m[1] !== undefined && m[1] !== '') found.add(m[1])
    }
  }
  return [...found]
}

function mentionedLiterally(key: string): boolean {
  const quoted = [`'${key}'`, `"${key}"`, `\`${key}\``]
  return TEXT.some((text) => quoted.some((q) => text.includes(q)))
}

describe('the locale files carry nothing unreachable', () => {
  const keys = leafKeys(ca)
  const dynamic = prefixes()

  // Sense aquestes dues, un escàner que no trobés res en silenci faria que
  // l'asserció de sota fos trivialment certa — la mateixa guarda que manté
  // `i18n-usage`.
  it('finds keys and dynamic prefixes at all, so an empty pass means nothing', () => {
    expect(keys.length).toBeGreaterThan(1000)
    expect(dynamic.length).toBeGreaterThan(20)
    expect(SOURCES.length).toBeGreaterThan(150)
  })

  it('has no key the code can never ask for', () => {
    const unreachable = keys.filter((key) => {
      const base = key.replace(PLURAL_SUFFIX, '')
      if (mentionedLiterally(key) || mentionedLiterally(base)) return false
      return !dynamic.some((p) => key.startsWith(p) || base.startsWith(p))
    })

    expect(unreachable.filter((k) => !KEPT_ON_PURPOSE.includes(k))).toEqual([])
  })

  // L'altra meitat: la llista d'excepcions ha de continuar sent honesta. Una
  // entrada que s'ha tornat accessible és una entrada que ja no s'hauria
  // d'excusar.
  it('does not excuse a key that is actually used', () => {
    const excusedButAlive = KEPT_ON_PURPOSE.filter(
      (key) => mentionedLiterally(key) || dynamic.some((p) => key.startsWith(p)),
    )

    expect(excusedButAlive).toEqual([])
  })
})
