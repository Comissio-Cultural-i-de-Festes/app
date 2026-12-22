import { globSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { RealtimeClient } from './noRealtime'

/**
 * El que `noRealtime.ts` dona per fet, comprovat contra la versió instal·lada.
 *
 * Es llegeix el codi de supabase-js i no es construeix cap client: a les proves
 * les dependències no passen per l'àlies de Vite, i un client de prova duria el
 * Realtime de debò. Quan una versió nova en demani alguna cosa més, això falla
 * abans que falli en obrir l'app.
 */

const lib = readFileSync('node_modules/@supabase/supabase-js/dist/index.mjs', 'utf8')
const body = lib.replaceAll(/\/\*[\s\S]*?\*\//g, '')

describe('supabase-js sense Realtime', () => {
  it('només en fa servir la classe', () => {
    const imported = /import \{([^}]+)\} from "@supabase\/realtime-js"/.exec(body)?.[1]
    expect(imported?.trim()).toBe('RealtimeClient')
  })

  it('i cada mètode que en crida hi és', () => {
    const called = new Set([...body.matchAll(/this\.realtime\.(\w+)/g)].map((m) => m[1] ?? ''))
    expect(called).toContain('setAuth')
    const client = new RealtimeClient()
    for (const name of called) expect(client, name).toHaveProperty(name)
  })

  it('canviar de testimoni no peta, i obrir un canal sí', async () => {
    const client = new RealtimeClient()
    await expect(client.setAuth()).resolves.toBeUndefined()
    expect(() => client.channel()).toThrow('Realtime')
  })

  it('ningú a l’app no obre cap canal', () => {
    const files = globSync('src/**/*.{ts,tsx}').filter((f) => !f.includes('noRealtime'))
    expect(files.length).toBeGreaterThan(100)
    const guilty = files.filter((f) => /\.channel\(|realtime-js/.test(readFileSync(f, 'utf8')))
    expect(guilty).toEqual([])
  })
})
