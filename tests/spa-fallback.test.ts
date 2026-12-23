import { existsSync, readdirSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

/**
 * Un `404.html` desactivaria el comportament SPA de Pages, i la regla de `_redirects`
 * la ignora per bucle.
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
