import { existsSync, readdirSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

/**
 * Els enllaços directes i les recàrregues han de continuar funcionant.
 *
 * Cloudflare Pages decideix si un projecte és una aplicació d'una sola pàgina
 * mirant si hi ha un 404.html de primer nivell. Sense un, serveix index.html per
 * a qualsevol cosa que no coincideixi amb un recurs, que és exactament el que
 * necessita un router del costat del client. Afegeix un 404.html i això s'atura,
 * en silenci: l'app encara funciona quan es clica, i només es trenca quan algú
 * obre /ranquing directament o fa refresh.
 *
 * L'altra meitat és que la regla habitual de `_redirects` no és la solució.
 * Pages rebutja "/*  /index.html  200" com un bucle infinit i l'ignora, perquè
 * index.html també coincideix amb /*. Enviar-la produeix un avís de build i cap
 * comportament.
 */

const PUBLIC_DIR = 'public'
const DIST = 'dist'

describe('the Pages SPA fallback', () => {
  it('has no 404.html, which is what enables it', () => {
    const offenders = [PUBLIC_DIR, DIST]
      .filter((dir) => existsSync(dir))
      .filter((dir) => readdirSync(dir).some((f) => f.toLowerCase() === '404.html'))

    expect(
      offenders,
      "A top-level 404.html turns off Cloudflare Pages' SPA fallback. Deep " +
        'links and refreshes will 404 while clicking around still works, so ' +
        'it will be reported as "the router is broken" weeks later.\n  ' +
        offenders.join('\n  '),
    ).toEqual([])
  })

  it('ships no _redirects file, because the SPA rule there is a no-op', () => {
    expect(
      existsSync(`${PUBLIC_DIR}/_redirects`),
      'Pages ignores "/*  /index.html  200" as an infinite loop and warns ' +
        'about it at build time. The fallback is already on; see public/_headers.',
    ).toBe(false)
  })
})
