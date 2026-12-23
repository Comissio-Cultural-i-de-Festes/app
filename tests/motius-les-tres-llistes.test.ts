import { readFileSync, globSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import ca from '@/i18n/locales/ca.json'
import en from '@/i18n/locales/en.json'
import es from '@/i18n/locales/es.json'

/**
 * Les llistes de motius han de coincidir: les files de `point_values` (els botons), l'allowlist
 * d'`award_points`, el CHECK de `points_log` i les traduccions. Es llegeix de les migracions i no
 * de la base.
 */

const MIGRATIONS = globSync('supabase/migrations/*.sql').sort()

function migrationsText(): string {
  return MIGRATIONS.map((f) => readFileSync(f, 'utf8')).join('\n')
}

/** L'última migració que reescriu la funció mana sobre les anteriors. */
function lastBodyOf(fn: string): string {
  const hits = MIGRATIONS.filter((f) =>
    new RegExp(`create or replace function public\\.${fn}\\b`).test(readFileSync(f, 'utf8')),
  )
  const file = hits.at(-1)
  if (file === undefined) throw new Error(`cap migració defineix ${fn}`)
  return readFileSync(file, 'utf8')
}

/** Els `insert` menys els `delete` posteriors. */
function motiusDeLEscala(): readonly string[] {
  const text = migrationsText()
  const posats = new Set<string>()
  // La xifra del final és el que separa una FILA —`('motiu', 'montaje', 20, 1)`—
  // del CHECK de la columna, que és `mena in ('motiu', 'tipus_esdeveniment')` i
  // encaixaria igual de bé amb un patró que només mirés les dues cometes.
  for (const m of text.matchAll(/\('motiu',\s*'([a-z_]+)',\s*\d+/g)) posats.add(m[1] ?? '')
  for (const m of text.matchAll(/delete from public\.point_values[^;]*clau\s*=\s*'([a-z_]+)'/g)) {
    posats.delete(m[1] ?? '')
  }
  return [...posats]
}

function allowlistDAwardPoints(): readonly string[] {
  const body = lastBodyOf('award_points')
  const llista = /p_motivo not in \(([^)]*)\)/.exec(body)?.[1] ?? ''
  return [...llista.matchAll(/'([a-z_]+)'/g)].flatMap((m) => (m[1] === undefined ? [] : [m[1]]))
}

function checkDePointsLog(): readonly string[] {
  const touching = MIGRATIONS.filter((f) =>
    /points_log_motivo_check|motivo\s+text\s/.test(readFileSync(f, 'utf8')),
  )
  const last = touching.at(-1)
  if (last === undefined) throw new Error('cap migració defineix el CHECK de motivo')
  const body = readFileSync(last, 'utf8')
  const llista = /motivo[^;]*?in \(([^)]*)\)/.exec(body)?.[1] ?? ''
  return [...llista.matchAll(/'([a-z_]+)'/g)].flatMap((m) => (m[1] === undefined ? [] : [m[1]]))
}

describe('les tres llistes de motius, i l’etiqueta', () => {
  it('l’escala només té els tres botons que la issue #2 hi deixa', () => {
    expect([...motiusDeLEscala()].sort()).toEqual(['montaje', 'propuso', 'trajo_gente'])
  })

  it('tot botó de l’escala es pot donar: cap fila fora de l’allowlist', () => {
    const allowlist = allowlistDAwardPoints()
    const orfes = motiusDeLEscala().filter((clau) => !allowlist.includes(clau))
    expect(
      orfes,
      'una fila a point_values sense entrada a l’allowlist dibuixa un botó que peta amb 22023',
    ).toEqual([])
  })

  it('i tot el que es pot donar pot existir: l’allowlist cap dins del CHECK', () => {
    const check = checkDePointsLog()
    const forats = allowlistDAwardPoints().filter((clau) => !check.includes(clau))
    expect(forats, 'award_points acceptaria un motiu que points_log rebutjaria').toEqual([])
  })

  it('cada botó de l’escala té etiqueta als tres idiomes', () => {
    for (const clau of motiusDeLEscala()) {
      for (const [nom, loc] of [
        ['ca', ca],
        ['es', es],
        ['en', en],
      ] as const) {
        const motius = (loc as { motive: Record<string, string> }).motive
        expect(
          motius[clau],
          `falta motive.${clau} a ${nom}.json: el botó sortiria amb la clau crua`,
        ).toBeTruthy()
      }
    }
  })

  it('i l’històric conserva la seva, encara que ja no sigui cap botó', () => {
    // Hi ha files antigues amb `conduir`: cal conservar la traducció.
    for (const [nom, loc] of [
      ['ca', ca],
      ['es', es],
      ['en', en],
    ] as const) {
      const motius = (loc as { motive: Record<string, string> }).motive
      expect(motius.conduir, `falta motive.conduir a ${nom}.json`).toBeTruthy()
    }
    expect(checkDePointsLog()).toContain('conduir')
  })
})
