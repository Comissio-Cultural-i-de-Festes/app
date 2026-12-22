import { globSync, readFileSync } from 'node:fs'

import { expect, it } from 'vitest'

/**
 * El permís de lectura d'aquestes columnes no distingeix la junta d'un soci: només
 * s'han de llegir per RPC.
 */
const TANCADES = /\b(pagado|prev_estado|checked_in_at|checked_in_by|was_registered)\b/

const lectures = globSync('src/**/*.{ts,tsx}')
  .filter((f) => !f.includes('.test.'))
  .flatMap((f) =>
    [
      ...readFileSync(f, 'utf8').matchAll(
        /\.from\('attendances'\)\s*\.select\(\s*(['"`])([\s\S]*?)\1/g,
      ),
    ].map((m) => ({ f, columnes: m[2] ?? '' })),
  )

it('troba les lectures de la taula', () => {
  expect(lectures.length).toBeGreaterThan(0)
})

it('cap consulta de la taula demana qui ha pagat ni quan va entrar', () => {
  expect(lectures.filter((l) => TANCADES.test(l.columnes))).toEqual([])
})
