import { globSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import ca from '../src/i18n/locales/ca.json' with { type: 'json' }

/**
 * Cap clau dels fitxers d'idioma no ha de quedar sense poder mostrar-se mai.
 *
 * Aquesta és la tercera direcció, i la que faltava. `i18n-usage` comprova
 * codi → idioma: cada clau que demana el codi existeix. `i18n-parity` comprova
 * idioma ↔ idioma: els tres fitxers coincideixen. Cap dels dos comprova idioma
 * → codi, així que una clau que ningú demana passava el CI per sempre — i n'hi
 * havia disset.
 *
 * No són inofensives. Dues, `errors.unauthorized` i `errors.expired`, semblaven
 * un camí d'error que funcionava i no ho era: res no les podia retornar, així que
 * la frase que prometien no apareixia mai. Qui llegís el fitxer d'idioma
 * raonablement concluiria que l'app diu a un soci que la sessió ha caducat. No
 * ho feia.
 *
 * PER QUÈ NO POT SER UN GREP SIMPLE. Una clau és accessible de tres maneres, i
 * només la primera és un literal pla:
 *
 *   1. `t('a.b.c')` — la ruta entre cometes.
 *   2. `t(`a.b.${row.motivo}`)` — només es veu el prefix fix, així que totes
 *      les claus que hi són sota són accessibles. Hi ha trenta-dos d'aquests
 *      prefixos.
 *   3. Com a literal RETORNAT per alguna cosa que no és una crida `t()`:
 *      `errorKey()` retorna `'errors.forbidden'`, `SCAN_PRESENTATION` porta
 *      `messageKey: 'scanner.ok'`, i un altre lloc fa `t(variable)`. Buscar la
 *      cadena entre cometes també cobreix aquest cas.
 *
 * A més, els sufixos de plural d'i18next: `foo_one` es demana com a `foo`.
 */

const SOURCES = globSync('src/**/*.{ts,tsx}')
const TEXT = SOURCES.map((f) => readFileSync(f, 'utf8'))

/** t(`a.b.${…}`) — totes les claus sota la part fixa són accessibles. */
const DYNAMIC_PREFIX = /\bt\(\s*`([A-Za-z0-9_.]*)\$\{/g

/** i18next guarda una clau en plural com `key_one`, `key_other`, … */
const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/

/**
 * Buida, i ha de continuar buida.
 *
 * Hi havia `legal.privacy` i `legal.terms`, que eren tan inaccessibles com les
 * disset claus que s'han esborrat, i es van conservar a propòsit: no hi havia
 * cap pantalla on un soci pogués llegir una política de privacitat o unes
 * condicions d'ús, en una app que guarda noms, números de telèfon i fotografies
 * de persones reals. Les claus eren l'única traça d'aquell buit.
 *
 * Les pantalles existeixen ara, així que l'excusa ha desaparegut amb elles.
 * Aquest és tot el disseny d'aquesta llista: una entrada deixa de ser permesa
 * en el moment que deixa de ser certa, i l'asserció de sota fa que el build
 * ho digui.
 */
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
