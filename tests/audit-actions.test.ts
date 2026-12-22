import { readFileSync, readdirSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import ca from '../src/i18n/locales/ca.json' with { type: 'json' }
import en from '../src/i18n/locales/en.json' with { type: 'json' }
import es from '../src/i18n/locales/es.json' with { type: 'json' }

/**
 * La pantalla d'auditoria construeix la clau a partir de les dades, i els altres tests
 * d'i18n no ho veuen. La llista surt del CHECK de `audit_log.accio`.
 */

const MIGRATIONS = 'supabase/migrations'

const CHECK = /add constraint audit_log_accio_check check \(accio in \(([^)]*)\)/

/** La migració més nova que declara la restricció (el nom porta la data). */
function actionsFromCheck(): string[] {
  const declared = readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => CHECK.exec(readFileSync(`${MIGRATIONS}/${f}`, 'utf8')))
    .filter((m): m is RegExpExecArray => m !== null)

  const last = declared.at(-1)
  if (last === undefined) throw new Error(`no CHECK on accio found under ${MIGRATIONS}`)
  return [...last[1]!.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]!)
}

const LOCALES = { ca, es, en } as const

function labels(locale: keyof typeof LOCALES): Record<string, string> {
  return LOCALES[locale].junta.audit.accio
}

describe('the audit log says who did what', () => {
  const actions = actionsFromCheck()

  // Sense això, una extracció que retornés res en silenci faria que totes les
  // asserciones de sota fossin trivialment certes — la mateixa trampa que el
  // test d'ús protegeix just al costat.
  it('finds the action list at all, so an empty pass means nothing', () => {
    // El número es toca a mà perquè afegir una acció sigui una decisió.
    expect(actions.length).toBe(35)
    expect(actions).toContain('transfer_owner')
    expect(new Set(actions).size).toBe(actions.length)
  })

  for (const locale of ['ca', 'es', 'en'] as const) {
    it(`${locale}.json has a sentence for every action`, () => {
      const missing = actions.filter((a) => typeof labels(locale)[a] !== 'string')
      expect(missing).toEqual([])
    })

    // L'altra direcció. Una etiqueta per a una acció que ningú escriu és pes mort
    // que sembla cobertura.
    it(`${locale}.json has no sentence for an action nothing writes`, () => {
      const extra = Object.keys(labels(locale)).filter((k) => !actions.includes(k))
      expect(extra).toEqual([])
    })
  }

  /** `reveal_push` l'escriu el cron sense actor: és l'única sense `{{actor}}`. */
  it('names the actor in the fallback, in all three locales', () => {
    for (const locale of ['ca', 'es', 'en'] as const) {
      const fallback = LOCALES[locale].junta.audit.other
      expect(fallback, locale).toContain('{{actor}}')
      expect(fallback, locale).toContain('{{accio}}')
    }
  })

  it('names the actor in every label except the one the cron writes', () => {
    for (const locale of ['ca', 'es', 'en'] as const) {
      const withoutActor = Object.entries(labels(locale))
        .filter(([, v]) => !v.includes('{{actor}}'))
        .map(([k]) => k)
      expect(withoutActor, locale).toEqual(['reveal_push'])
    }
  })
})
