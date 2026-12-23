import { readFileSync, globSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

/**
 * Què deixa crear `award_points`, llegit de l'última migració que la defineix i no de la base
 * local. `conduir` no s'ha de poder crear, però s'ha de quedar al CHECK de `points_log`: hi ha
 * files antigues.
 */

const MIGRATIONS = globSync('supabase/migrations/*.sql').sort()

/** L'última migració que torna a escriure la funció mana sobre les anteriors. */
function lastDefinitionOf(fn: string): { file: string; body: string } {
  const hits = MIGRATIONS.filter((f) =>
    new RegExp(`create or replace function public\\.${fn}\\b`).test(readFileSync(f, 'utf8')),
  )
  const file = hits.at(-1)
  if (file === undefined) throw new Error(`cap migració defineix ${fn}`)
  return { file, body: readFileSync(file, 'utf8') }
}

describe("l'allowlist d'award_points, tal com es desplega", () => {
  it('no deixa crear `conduir`: és el motiu que la issue #2 retira', () => {
    const { file, body } = lastDefinitionOf('award_points')
    const allowlist = /p_motivo not in \(([^)]*)\)/.exec(body)?.[1] ?? ''
    expect(allowlist, `l'última definició és a ${file}`).not.toContain('conduir')
  })

  it('i sí `trajo_gente`, que és l’únic motiu de cotxe que queda', () => {
    const { body } = lastDefinitionOf('award_points')
    const allowlist = /p_motivo not in \(([^)]*)\)/.exec(body)?.[1] ?? ''
    expect(allowlist).toContain('trajo_gente')
  })

  it('sense perdre la nota obligatòria de `manual` que hi va posar la 72', () => {
    const { body } = lastDefinitionOf('award_points')
    expect(body).toMatch(/p_motivo = 'manual' and v_nota is null/)
  })

  /** `private.nota_neta` (migració 77): un `create or replace` sobre una còpia vella la perdria. */
  it('i la mesura la fa `private.nota_neta`, que és on viu la llista de blancs', () => {
    const { file, body } = lastDefinitionOf('award_points')
    expect(body, `l'última definició és a ${file}`).toMatch(
      /v_nota\s+text\s*:=\s*private\.nota_neta\(/,
    )
  })

  it('ni la verja de restar, que continua sent de l’owner fora de `manual`', () => {
    const { body } = lastDefinitionOf('award_points')
    expect(body).toMatch(/p_puntos < 0 and p_motivo <> 'manual' and not private\.is_owner\(\)/)
  })

  it('i el CHECK de points_log continua acceptant `conduir`: l’històric no es reescriu', () => {
    const touching = MIGRATIONS.filter((f) =>
      /points_log_motivo_check|motivo\s+text\s/.test(readFileSync(f, 'utf8')),
    )
    const last = touching.at(-1)
    expect(last, 'cap migració defineix el CHECK de motivo').toBeDefined()
    expect(readFileSync(last!, 'utf8')).toContain('conduir')
  })
})
