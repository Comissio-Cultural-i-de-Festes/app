import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'

import { describe, expect, it } from 'vitest'

/**
 * La targeta que WhatsApp o Instagram construeixen a partir d'un enllaç enganxat.
 *
 * Els crawlers no executen JavaScript, així que veuen index.html i res més, a
 * cada URL. Aquesta és la propietat que cal protegir: les etiquetes són
 * estàtiques i idèntiques per a /esdeveniment/<id> i per a /, per això un
 * esdeveniment que encara no s'ha destapat no mostra res de si mateix en una
 * vista prèvia.
 *
 * No s'escriu res de l'associació a les etiquetes: el nom i la descripció vénen
 * de VITE_* com la resta del head.
 */

const html = readFileSync('index.html', 'utf8')
const config = readFileSync('vite.config.ts', 'utf8')

function tag(attr: 'property' | 'name', key: string): string | null {
  const match = new RegExp(`<meta\\s+${attr}="${key}"\\s+content="([^"]*)"`).exec(html)
  return match?.[1] ?? null
}

// El generador escriu índexs de quatre bits sense filtres de fila. Els
// decodifiquem per comprovar l'obra i l'opacitat, que les dimensions de la
// capçalera no poden demostrar.
function pixels(name: string) {
  const png = readFileSync(`public/${name}`)
  const width = png.readUInt32BE(16)
  const height = png.readUInt32BE(20)
  expect([...png.subarray(24, 26)]).toEqual([4, 3])
  const image = []
  let alpha: Buffer | undefined
  for (let at = 8; at < png.length;) {
    const size = png.readUInt32BE(at)
    const type = png.toString('ascii', at + 4, at + 8)
    const data = png.subarray(at + 8, at + 8 + size)
    if (type === 'IDAT') image.push(data)
    if (type === 'tRNS') alpha = data
    at += size + 12
  }
  const rows = inflateSync(Buffer.concat(image))
  const stride = 1 + Math.ceil(width / 2)
  const index = (x: number, y: number) => {
    const byte = rows[y * stride + 1 + (x >> 1)] ?? 0
    return x % 2 === 0 ? byte >> 4 : byte & 15
  }
  return { width, height, index, alpha }
}

describe('the link preview tags', () => {
  it.each([
    ['property', 'og:title'],
    ['property', 'og:description'],
    ['property', 'og:image'],
    ['property', 'og:image:width'],
    ['property', 'og:image:height'],
    ['property', 'og:image:alt'],
    ['property', 'og:type'],
    ['property', 'og:site_name'],
    ['name', 'twitter:card'],
    ['name', 'description'],
  ] as const)('has %s %s, and not empty', (attr, key) => {
    expect(tag(attr, key)).toBeTruthy()
  })

  it('asks for the large image card', () => {
    expect(tag('name', 'twitter:card')).toBe('summary_large_image')
  })

  it('takes the name, the description and the site address from the environment', () => {
    expect(tag('property', 'og:title')).toBe('%VITE_APP_NAME%')
    expect(tag('property', 'og:site_name')).toBe('%VITE_APP_SHORT_NAME%')
    expect(tag('property', 'og:description')).toBe('%OG_DESCRIPTION%')
    expect(tag('property', 'og:image')).toBe('%OG_IMAGE_URL%')
  })

  it('has no per-page value: nothing in the preview can name an event', () => {
    const tags = html.match(/<meta\s+(?:property|name)="(?:og|twitter):[^>]*>/g) ?? []
    for (const t of tags) expect(t).not.toMatch(/esdeveniment|event|\$\{/i)
  })

  it('points at an image that is 1200x630', () => {
    const file = readFileSync('public/og-image.png')
    expect(file.subarray(1, 4).toString('latin1')).toBe('PNG')
    expect(file.readUInt32BE(16)).toBe(1200)
    expect(file.readUInt32BE(20)).toBe(630)
    expect(tag('property', 'og:image:width')).toBe('1200')
    expect(tag('property', 'og:image:height')).toBe('630')
  })

  it('keeps the complete preview on a flat field', () => {
    const { width, height, index, alpha } = pixels('og-image.png')
    expect(alpha).toBeUndefined()
    let ink = 0
    let margin = Infinity
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (index(x, y) !== 0) {
          margin = Math.min(margin, x, y, width - x - 1, height - y - 1)
          ink++
        }
      }
    }
    expect(margin).toBeGreaterThan(60)
    expect(ink).toBeGreaterThan(10_000)
  })

  it('keeps maskable artwork inside the safe circle on an opaque background', () => {
    const { width, height, index, alpha } = pixels('pwa-maskable-512x512.png')
    expect([width, height]).toEqual([512, 512])
    expect(alpha).toBeUndefined()
    let radius = 0
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (index(x, y) !== 0) {
          radius = Math.max(radius, Math.hypot(x + 0.5 - width / 2, y + 0.5 - height / 2))
        }
      }
    }
    expect(radius).toBeGreaterThan(100)
    expect(radius).toBeLessThan(width * 0.4)
  })

  it('uses a transparent silhouette for the notification badge', () => {
    const { index, alpha } = pixels('push-badge.png')
    expect(alpha?.[index(0, 0)]).toBe(0)
    expect(alpha?.includes(255)).toBe(true)
    expect(readFileSync('public/push.js', 'utf8')).toContain("badge: '/push-badge.png'")
  })

  it('keeps the image out of the service worker precache', () => {
    expect(config).toMatch(/globIgnores:\s*\[[^\]]*og-image\.png/)
  })

  it('serves the image with a cache lifetime that is not forever', () => {
    const headers = readFileSync('public/_headers', 'utf8')
    expect(headers).toMatch(/\/og-image\.png\s*\n\s*Cache-Control: public, max-age=\d+\s*\n/)
  })
})
