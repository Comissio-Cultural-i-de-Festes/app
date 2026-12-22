import { readFileSync } from 'node:fs'
import { globSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import ca from '../src/i18n/locales/ca.json' with { type: 'json' }

/**
 * Totes les claus que demana el codi existeixen.
 *
 * i18next no llança error per una clau que falta: renderitza la pròpia clau. Així
 * que `t('home.places.open')` en una pantalla que ningú no ha obert en català
 * posa el literal HOME.PLACES.OPEN en tipografia de display de quaranta píxels a
 * la pantalla d'inici, i l'única manera de saber-ho és mirar aquesta pantalla en
 * aquest estat. Esborrar una clau durant una reescriptura i deixar una crida sense
 * tocar és un error fàcil i lleig.
 *
 * El test de paritat del costat comprova que els tres idiomes coincideixen entre
 * ells. Aquest comprova que coincideixen amb el codi.
 */

const SOURCES = globSync('src/**/*.{ts,tsx}').filter((f) => !f.includes('.test.'))

/** t('a.b.c') i t("a.b.c"), amb o sense segon argument. */
const STATIC_KEY = /\bt\(\s*['"]([a-zA-Z0-9_.]+)['"]/g

/** t(`a.b.${…}`) — només es pot comprovar el prefix fix. */
const DYNAMIC_PREFIX = /\bt\(\s*`([a-zA-Z0-9_.]*)\$\{/g

type Tree = Record<string, unknown>

function lookup(key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) => {
    if (typeof node !== 'object' || node === null) return undefined
    return (node as Tree)[part]
  }, ca)
}

/** i18next guarda una clau en plural com `key_one` i `key_other`. */
function resolves(key: string): boolean {
  if (typeof lookup(key) === 'string') return true
  return typeof lookup(`${key}_other`) === 'string'
}

/**
 * Els comentaris no són crides.
 *
 * Els comentaris de documentació d'aquest codi mostren com s'usen les coses, i un
 * exemple com `t('home.welcome', { association })` és il·lustratiu, no real. Una
 * comprovació que llegeix la seva pròpia documentació com a prova cau en l'error
 * contrari: aquí produeix una falsa alarma, i la solució a una falsa alarma sol
 * ser debilitar la comprovació.
 */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

function collect(pattern: RegExp): { key: string; file: string }[] {
  const found: { key: string; file: string }[] = []
  for (const file of SOURCES) {
    const source = stripComments(readFileSync(file, 'utf8'))
    for (const match of source.matchAll(new RegExp(pattern))) {
      const key = match[1]
      if (key !== undefined && key !== '') found.push({ key, file })
    }
  }
  return found
}

describe('the translation keys the code uses', () => {
  it('finds call sites at all, so an empty pass means nothing', () => {
    // Sense això, tot el fitxer passaria trivialment el dia que la regex deixi de
    // coincidir, que és el mode de fallada de tots els tests d'escaneig que mai
    // s'han escrit.
    expect(collect(STATIC_KEY).length).toBeGreaterThan(40)
  })

  it('all exist in ca.json', () => {
    const missing = collect(STATIC_KEY)
      .filter(({ key }) => !resolves(key))
      .map(({ key, file }) => `${key}  (${file})`)

    expect(
      [...new Set(missing)].sort(),
      'i18next renders a missing key as the key itself, so these appear on ' +
        'screen in capitals rather than failing.',
    ).toEqual([])
  })

  it('and the fixed part of every computed key names something real', () => {
    const missing = collect(DYNAMIC_PREFIX)
      .map(({ key, file }) => ({ key: key.replace(/\.$/, ''), file }))
      .filter(({ key }) => typeof lookup(key) !== 'object' || lookup(key) === null)
      .map(({ key, file }) => `${key}  (${file})`)

    expect([...new Set(missing)].sort()).toEqual([])
  })
})
