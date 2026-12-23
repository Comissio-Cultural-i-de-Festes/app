import { globSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { notaNeta } from '../src/features/junta/notaNeta'

/**
 * El formulari i `private.nota_neta` han de tractar els mateixos caràcters com a blancs. Aquí es
 * llegeix la migració; la comparació contra la base és a `tests/rls/junta_ajust.test.ts`.
 */

const MIGRACIONS = globSync('supabase/migrations/*.sql').sort()

/** L'última migració que torna a escriure la funció mana sobre les anteriors. */
function ultimaNotaNeta(): { file: string; body: string } {
  const hits = MIGRACIONS.filter((f) =>
    /create or replace function private\.nota_neta\b/.test(readFileSync(f, 'utf8')),
  )
  const file = hits.at(-1)
  if (file === undefined) throw new Error('cap migració defineix private.nota_neta')
  return { file, body: readFileSync(file, 'utf8') }
}

/** El patró s'ancora al prefix sencer perquè el `]` de `[:space:]` no el talli. */
function blancsExplicitsDeLaMigracio(body: string): string[] {
  // Sense `'^[` es trobaria un comentari; la bandera `s` cal per U+2028 i U+2029.
  const classe = /'\^\[\[:space:\](.*?)\]\+'/s.exec(body)?.[1]
  if (classe === undefined) throw new Error('no s’ha trobat la classe de blancs a la migració')

  const punts = [...classe]
  const sortida: string[] = []
  for (let i = 0; i < punts.length; i++) {
    if (punts[i + 1] === '-' && punts[i + 2] !== undefined) {
      const desde = punts[i]!.codePointAt(0)!
      const fins = punts[i + 2]!.codePointAt(0)!
      for (let c = desde; c <= fins; c++) sortida.push(String.fromCodePoint(c))
      i += 2
    } else {
      sortida.push(punts[i]!)
    }
  }
  return sortida
}

/** El que `[[:space:]]` governa. Tot el que la migració hi afegeix és de sobre. */
const ON_MANA_LA_CONFIGURACIO_REGIONAL = 0x0100

/** Perquè el missatge d'una fallada digui quin caràcter i no una taca. */
const nom = (c: string) => `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`

describe('la llista de blancs del formulari i la de la migració', () => {
  it('la migració continua ancorant la seva classe a `[[:space:]]`', () => {
    // Sense aquest prefix, tot el que el client retalla per sota de U+0100
    // deixaria de tenir cap justificació i la prova de sota no provaria res.
    const { file, body } = ultimaNotaNeta()
    expect(body, `l'última definició és a ${file}`).toContain('[[:space:]')
  })

  it('el formulari retalla tot el que la migració hi posa explícitament', () => {
    const { file, body } = ultimaNotaNeta()
    const deixats = blancsExplicitsDeLaMigracio(body).filter((c) => notaNeta(c) !== '')
    expect(deixats.map(nom), `la llista explícita és a ${file}`).toEqual([])
  })

  it('i no en retalla cap que no sigui ni de la migració ni de `[[:space:]]`', () => {
    // La direcció contrària: que no surti «falta la nota» amb la nota escrita.
    const explicits = new Set(blancsExplicitsDeLaMigracio(ultimaNotaNeta().body))
    const sobrers: string[] = []
    for (let c = 0x0100; c <= 0xffff; c++) {
      if (c >= 0xd800 && c <= 0xdfff) continue
      const car = String.fromCodePoint(c)
      if (notaNeta(car) === '' && !explicits.has(car)) sobrers.push(car)
    }
    expect(sobrers.map(nom)).toEqual([])
  })

  it('i el que retalla per sota de U+0100 és cosa de `[[:space:]]` i de ningú més', () => {
    // Per sota de U+0100 els únics blancs són els de control, l'espai i l'espai dur; així no cal
    // expandir `[[:space:]]` aquí.
    const baixos: string[] = []
    for (let c = 0x0001; c < ON_MANA_LA_CONFIGURACIO_REGIONAL; c++) {
      const car = String.fromCodePoint(c)
      if (notaNeta(car) === '') baixos.push(car)
    }
    expect(baixos.map(nom)).toEqual([
      'U+0009',
      'U+000A',
      'U+000B',
      'U+000C',
      'U+000D',
      'U+001C',
      'U+001D',
      'U+001E',
      'U+001F',
      'U+0020',
      'U+0085',
      'U+00A0',
    ])
  })
})
