import { readFileSync } from 'node:fs'
import { globSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

/**
 * A l'app instal·lada, amb `status-bar-style: black`, `env(safe-area-inset-top)` val 0. Cal fer
 * servir `--ds-safe-top-min` o `max()`.
 */

const SOURCES = globSync('src/**/*.tsx').filter((f) => !f.includes('.test.'))

/** Sense comentaris, que poden citar el patró. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

/** `--ds-safe-top` que no és `--ds-safe-top-min`. */
const RAW_TOKEN = /--ds-safe-top(?!-min)/

interface Use {
  readonly file: string
  readonly line: number
  readonly text: string
}

function collect(): { raw: Use[]; floored: Use[] } {
  const raw: Use[] = []
  const floored: Use[] = []
  for (const file of SOURCES) {
    const source = stripComments(readFileSync(file, 'utf8'))
    source.split('\n').forEach((text, i) => {
      const use = { file, line: i + 1, text: text.trim() }
      if (text.includes('--ds-safe-top-min')) floored.push(use)
      else if (RAW_TOKEN.test(text)) (text.includes('max(') ? floored : raw).push(use)
    })
  }
  return { raw, floored }
}

describe('el safe-area de dalt', () => {
  const { raw, floored } = collect()

  it('es fa servir en algun lloc, perquè un test que no troba res passa per no mirar', () => {
    // Sense això, el dia que el token es digui d'una altra manera el fitxer
    // sencer passa en va, que és com acaben tots els tests que escanegen codi.
    expect(floored.length).toBeGreaterThan(10)
  })

  it('no es fa servir mai cru sense un terra', () => {
    expect(
      raw.map((u) => `${u.file}:${String(u.line)} — ${u.text}`),
      'fes servir --ds-safe-top-min, o embolcalla --ds-safe-top en max(…, 12px)',
    ).toEqual([])
  })
})

/**
 * En fer scroll el contingut passa per sota de la barra d'estat: cal `<SafeTop />`, una capçalera
 * `sticky` a `--ds-sticky-top` o `JuntaHeader`.
 */
describe('la franja de la barra d’estat', () => {
  /** `QrScreen` no fa scroll, i la franja li mouria el QR. */
  const DELIBERADES = ['src/features/qr/QrScreen.tsx']

  const cobreix = (source: string) =>
    source.includes('<SafeTop') ||
    source.includes('sticky top-[var(--ds-sticky-top)]') ||
    source.includes('<JuntaHeader')

  it('la tapa a cada pantalla amb barra de pestanyes', () => {
    const nues = SOURCES.filter((file) => {
      const ruta = file.split(/[\\/]/).join('/')
      // Pantalles i prou. `TabBar` anomena la classe al comentari que explica
      // què fa, i no és una pantalla ni té res a tapar.
      if (!ruta.endsWith('Screen.tsx')) return false
      if (DELIBERADES.some((d) => ruta.endsWith(d))) return false

      const source = stripComments(readFileSync(file, 'utf8'))
      if (!source.includes('with-tabbar')) return false
      return !cobreix(source)
    })

    expect(
      nues,
      `Aquestes pantalles deixen el contingut passar per darrere del rellotge en fer scroll. ` +
        `Posa-hi <SafeTop /> com a primer fill del <main>, o una capçalera sticky a ` +
        `--ds-sticky-top:\n${nues.join('\n')}`,
    ).toEqual([])
  })
})
