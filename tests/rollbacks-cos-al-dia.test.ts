import { globSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * Un rollback no pot desfer en silenci una migració posterior. `supabase/rollbacks/` no s'aplica
 * mai a les proves, així que es comprova entre fitxers.
 */

const MIGRATIONS = globSync('supabase/migrations/*.sql').sort()
const ROLLBACKS = globSync('supabase/rollbacks/*.sql').sort()

const DEFINEIX = /create\s+or\s+replace\s+function\s+([a-z_]+\.[a-z_0-9]+)\s*\(/gi

/** El número de migració d'un nom de fitxer: `..._76_conduir...` → `76`. */
function numero(file: string): string {
  const m = /^(?:\d{14}_)?([0-9]+[a-z]?)_/.exec(basename(file))?.[1]
  if (m === undefined) throw new Error(`nom de fitxer inesperat: ${file}`)
  return m
}

function funcions(file: string): Set<string> {
  return new Set(
    [...readFileSync(file, 'utf8').matchAll(DEFINEIX)].map((m) => (m[1] ?? '').toLowerCase()),
  )
}

/**
 * La capçalera: tot el que hi ha abans de la primera sentència.
 *
 * És on mira qui ha d'executar el fitxer, i per tant l'únic lloc on un avís
 * d'ordre compta. Escrit al mig del cos no el llegeix ningú a temps.
 */
function capcalera(file: string): string {
  const txt = readFileSync(file, 'utf8')
  const i = txt.search(/^\s*(create|do|alter|insert|update|delete|drop|revoke|grant|comment)\b/im)
  return i === -1 ? txt : txt.slice(0, i)
}

const ORDRE = new Map(MIGRATIONS.map((f) => [numero(f), f]))

/** Les migracions que tornen a escriure `fn` DESPRÉS de la migració `num`. */
function posteriors(num: string, fn: string): string[] {
  const jo = ORDRE.get(num)
  if (jo === undefined) throw new Error(`cap migració amb el número ${num}`)
  return MIGRATIONS.filter((f) => f > jo && funcions(f).has(fn)).map(numero)
}

describe('els rollbacks no desfan el que ve després', () => {
  it.each(ROLLBACKS.map((f) => [basename(f), f]))(
    '%s anomena a la capçalera cada migració posterior que toca les seves funcions',
    (_nom, file) => {
      const num = numero(file)
      const head = capcalera(file)
      for (const fn of funcions(file)) {
        for (const n of posteriors(num, fn)) {
          expect(
            head,
            `aquest fitxer reescriu ${fn} i la migració ${n} també: desfer-lo la desfà, i la ` +
              `capçalera no ho diu. O s'hi escriu, o el cos es reescriu sobre el de la ${n}.`,
          ).toMatch(new RegExp(`\\b${n}\\b`))
        }
      }
    },
  )

  /*
   * Segona regla: si l'última migració ja crida `private.nota_neta`, el rollback no pot tornar a
   * escriure el `btrim` a mà. Els comentaris no compten.
   */
  it.each(ROLLBACKS.map((f) => [basename(f), f]))(
    '%s no torna a escriure a mà la neteja de la nota que la 77 va tancar en una funció',
    (_nom, file) => {
      const alDia = [...funcions(file)].some((fn) => {
        const ultima = MIGRATIONS.filter((f) => funcions(f).has(fn)).at(-1)
        return ultima !== undefined && readFileSync(ultima, 'utf8').includes('private.nota_neta(')
      })
      if (!alDia) return

      const codi = readFileSync(file, 'utf8').replace(/--[^\n]*/g, '')
      expect(
        codi,
        'la neteja d’una nota es crida, no es copia: `private.nota_neta`, migració 77.',
      ).not.toMatch(/btrim\s*\(\s*coalesce\s*\(\s*p_nota/)
    },
  )
})
