import { readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

import { globSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * La service role salta totes les polítiques de `supabase/`. És l'única
 * credencial que fa irrellevant tota la seguretat d'aquest repo, així que la
 * pregunta no és si s'usa bé avui, sinó si es manté fora dels llocs on seria una
 * drecera demà.
 *
 * És una drecera sempre que RLS resulti incòmode: una consulta no retorna res, la
 * manera més ràpida de fer-la retornar alguna cosa és la clau de servei, i la
 * solució sembla que funciona. Aquest test és el que impedeix que això passi en
 * silenci.
 *
 * Hi ha dos arbres absolutament vetats:
 *
 *   src/                  s'executa al navegador. Una clau de servei aquí
 *                         aniria dins del bundle, cosa que també detecta el grep
 *                         de la sortida del build al CI — però per aleshores ja
 *                         s'ha escrit, revisat i fusionat.
 *   supabase/functions/   s'executa al servidor, on la clau hi és disponible i
 *                         on agafar-la és genuïnament temptador. La funció de
 *                         fitxada no la usa a propòsit: l'escalada viu en una
 *                         funció SECURITY DEFINER que fa exactament una cosa, i
 *                         la base de dades fa complir el contracte en lloc del
 *                         TypeScript.
 *
 * `tests/rls/` sí que la pot usar, però només contra l'stack local, perquè per
 * demostrar que el recompte d'un soci està filtrat cal conèixer el no filtrat.
 * Aquella clau la genera `supabase start` i es llegeix en execució; mai no
 * s'escriu enlloc.
 */

const FORBIDDEN = /service_role|SERVICE_ROLE|sb_secret_/

const TREES = ['src', join('supabase', 'functions')]

function sourceFiles(tree: string): string[] {
  try {
    return globSync(join(tree, '**', '*.{ts,tsx,js,jsx}'))
  } catch {
    return []
  }
}

describe('the service role stays out of shipped code', () => {
  it.each(TREES)('%s mentions no privileged credential', (tree) => {
    const offenders = sourceFiles(tree)
      .filter((file) => FORBIDDEN.test(readFileSync(file, 'utf8')))
      .map((file) => relative(process.cwd(), file).split(sep).join('/'))

    expect(
      offenders,
      `The service role bypasses every policy. If a query is coming back empty, the ` +
        `answer is a policy or a SECURITY DEFINER function, not this key.\n  ` +
        offenders.join('\n  '),
    ).toEqual([])
  })

  it('and does not appear in .env.example, not even as an empty name', () => {
    // Un nom comentat és una invitació: indica al següent que la variable s'espera
    // i li dóna on enganxar-hi un valor real.
    expect(FORBIDDEN.test(readFileSync('.env.example', 'utf8'))).toBe(false)
  })
})
