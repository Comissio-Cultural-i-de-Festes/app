import { readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

import { globSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * La service role se salta la RLS: no pot ser a `src/` ni a `supabase/functions/`.
 * `tests/rls` només amb la clau local.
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
