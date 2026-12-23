// @vitest-environment node
/**
 * El JS que carrega el wasm surt del zxing-wasm de barcode-detector i el binari, del que importa
 * decoder.ts. Han de ser la mateixa versió o, en un iPhone, l'escàner no llegeix res sense dir-ho.
 */
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

interface Pkg {
  name?: string
  version?: string
  dependencies: Record<string, string>
}

const here = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)

/** Versió del paquet zxing-wasm que conté `entry`, llegida del seu package.json. */
function zxingVersionOf(entry: string): string {
  let dir = dirname(entry)
  for (;;) {
    try {
      const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as Pkg
      if (pkg.name === 'zxing-wasm') return pkg.version!
    } catch {
      // keep climbing
    }
    const up = dirname(dir)
    if (up === dir) throw new Error('zxing-wasm package.json not found')
    dir = up
  }
}

describe('zxing-wasm', () => {
  it('el wasm de l’app i el JS de barcode-detector són de la mateixa versió', () => {
    const detectorDir = dirname(require.resolve('barcode-detector/ponyfill'))
    const appCopy = zxingVersionOf(require.resolve('zxing-wasm/reader/zxing_reader.wasm'))
    const detectorCopy = zxingVersionOf(
      createRequire(join(detectorDir, 'x.js')).resolve('zxing-wasm/reader'),
    )
    expect(appCopy).toBe(detectorCopy)
  })

  it('l’arrel declara zxing-wasm exacte, sense ^ ni ~', () => {
    const pkg = JSON.parse(readFileSync(join(here, '../../../package.json'), 'utf8')) as Pkg
    expect(pkg.dependencies['zxing-wasm']).toMatch(/^\d+\.\d+\.\d+$/)
  })
})
