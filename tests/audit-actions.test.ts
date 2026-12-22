import { readFileSync, readdirSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import ca from '../src/i18n/locales/ca.json' with { type: 'json' }
import en from '../src/i18n/locales/en.json' with { type: 'json' }
import es from '../src/i18n/locales/es.json' with { type: 'json' }

/**
 * Cada acció que la base de dades escriu al registre d'auditoria té una frase
 * en els tres idiomes.
 *
 * Aquesta és la llacuna que els altres dos tests d'i18n no poden veure.
 * `i18n-usage` comprova les claus que demana el codi; `i18n-parity` compara els
 * tres idiomes entre ells. Però la pantalla d'auditoria construeix la clau a
 * partir de les DADES — `t(`junta.audit.accio.${row.accio}`)` — així que un valor
 * que escriuen les migracions i que els idiomes no tenen no falla enlloc: ni al
 * typecheck, ni en cap dels dos tests d'i18n, ni a pgTAP. Apareix com una línia
 * del propi registre de la junta que no diu qui ho ha fet.
 *
 * Això no és hipotètic. Cinc dels vint-i-un valors no tenien etiqueta, i el
 * fallback (`junta.audit.other`) no interpolava l'actor, així que transferir la
 * propietat de l'associació es llegia «Ha passat una cosa: transfer_owner» sense
 * cap nom al darrere. La migració 52 se n'havia adonat d'un dels cinc i només
 * ho havia apuntat.
 *
 * La llista de valors viu a la restricció CHECK de `audit_log.accio`, afegida per
 * la migració 57, així que afegir una acció obliga a fer una migració, i la
 * migració obliga a posar les etiquetes.
 */

const MIGRATIONS = 'supabase/migrations'

const CHECK = /add constraint audit_log_accio_check check \(accio in \(([^)]*)\)/

/**
 * Els valors dins de `check (accio in ( … ))`, de la migració MÉS NOVA que
 * declara la restricció.
 *
 * Abans apuntava a la migració 57, cosa que era correcta mentre la 57 era l'única
 * que la declarava. La migració 67 la torna a declarar amb tres accions més, i
 * una constant que apuntés a la 57 hauria seguit llegint la llista antiga —
 * fallant no com «una acció sense etiqueta», que diria què ha passat, sinó com
 * tres etiquetes per a accions que ningú escriu, en els tres idiomes alhora.
 *
 * Ordenar pel nom del fitxer és ordenar per quan es va executar: el prefix és
 * una marca de temps.
 */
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
    // 24 fins a la migració 68; la 73 hi afegeix `avis`, `retira_avis` i
    // `set_avis_tipus`, la 90 `consulta_viatgers` i `set_demana_viatger`, i la
    // 93 `valida_avis` i `rebutja_avis`. Aquest número es toca a mà a posta: és
    // el que obliga que afegir una acció sigui una decisió i no una passada.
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

  /**
   * El fallback també ha de nomenar l'actor.
   *
   * És el que rep una acció abans que algú escrigui la seva etiqueta, i tot el
   * sentit del registre és que porti un nom. `reveal_push` és l'única acció que
   * escriu el cron amb un actor null, així que és l'única etiqueta que a
   * propòsit no té `{{actor}}`.
   */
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
