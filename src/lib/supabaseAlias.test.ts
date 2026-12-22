import { globSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import * as functions from './noFunctions'
import * as iceberg from './noIceberg'
import * as realtime from './noRealtime'

/**
 * Tres peces de Supabase que no van al paquet, comprovades contra la versió
 * instal·lada: que qui les importa no en demana res que no hi hagi, i que ningú a
 * l'app no les fa servir.
 *
 * Es llegeix el codi de les biblioteques i no es construeix cap client: a les
 * proves les dependències no passen per l'àlies de Vite, i un client de prova
 * duria les de debò. Quan una versió nova en demani alguna cosa més, això falla
 * abans que falli en obrir l'app.
 */

const code = (path: string) =>
  readFileSync(`node_modules/@supabase/${path}/dist/index.mjs`, 'utf8').replaceAll(
    /\/\*[\s\S]*?\*\//g,
    '',
  )

const client = code('supabase-js')
const storage = code('storage-js')

function importedFrom(source: string, library: string): string[] {
  const names = new RegExp(`import \\{([^}]+)\\} from "${library}"`).exec(source)?.[1]
  expect(names, library).toBeDefined()
  return (names ?? '').split(',').map((n) => n.trim().split(' ')[0] ?? '')
}

describe('el que no va al paquet', () => {
  it.each([
    ['@supabase/realtime-js', client, realtime],
    ['@supabase/functions-js', client, functions],
    ['iceberg-js', storage, iceberg],
  ])('de %s hi és tot el que se n’importa', (library, source, stub) => {
    for (const name of importedFrom(source, library)) expect(stub, name).toHaveProperty(name)
  })

  it('del Realtime, cada mètode que supabase-js crida tot sol', () => {
    const called = new Set([...client.matchAll(/this\.realtime\.(\w+)/g)].map((m) => m[1] ?? ''))
    expect(called).toContain('setAuth')
    const stub = new realtime.RealtimeClient()
    for (const name of called) expect(stub, name).toHaveProperty(name)
  })

  it('canviar de testimoni no peta, i fer servir el que no hi és sí', async () => {
    const stub = new realtime.RealtimeClient()
    await expect(stub.setAuth()).resolves.toBeUndefined()
    expect(() => stub.channel()).toThrow('Realtime')
    expect(() => new functions.FunctionsClient()).toThrow('funcions')
    expect(() => new iceberg.IcebergRestCatalog()).toThrow('Iceberg')
  })

  it('i ningú a l’app no en fa servir cap', () => {
    const files = globSync('src/**/*.{ts,tsx}').filter((f) => !/\.test\.|\/no[A-Z]/.test(f))
    expect(files.length).toBeGreaterThan(100)
    const used = /\.channel\(|\.functions\b|storage\.(?:analytics|vectors)\b|realtime-js/
    expect(files.filter((f) => used.test(readFileSync(f, 'utf8')))).toEqual([])
  })
})
