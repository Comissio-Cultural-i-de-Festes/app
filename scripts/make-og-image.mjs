/**
 * Renderitza la marca completa de l'app per a la previsualització d'enllaç
 * genèrica. Passa --icons per regenerar també les icones del sistema i la insígnia
 * monocroma de notificació.
 *
 * Requereix Node 24 i Chrome o Chromium (CHROME_PATH sobreescriu la seva ruta).
 * Un fork pot proporcionar la seva icona vectorial d'un sol color via APP_ICON_SVG,
 * i el seu color de fons de sis dígits via APP_ICON_BACKGROUND.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { crc32, deflateSync } from 'node:zlib'

const root = fileURLToPath(new URL('../', import.meta.url))
const source = process.env.APP_ICON_SVG ?? join(root, 'src/config/Comi-crema.svg')
const svg = readFileSync(source, 'utf8')
const [, , logoWidth, logoHeight] =
  /<svg\b[^>]*\bviewBox="([^"]+)"/
    .exec(svg)?.[1]
    .trim()
    .split(/[\s,]+/)
    .map(Number) ?? []
if (!(
  Number.isFinite(logoWidth) &&
  logoWidth > 0 &&
  Number.isFinite(logoHeight) &&
  logoHeight > 0
)) {
  throw new Error('The SVG must define a viewBox with positive width and height.')
}

const tokens = readFileSync(join(root, 'src/styles/tokens.css'), 'utf8')
const background =
  process.env.APP_ICON_BACKGROUND ?? /--ds-brand-red:\s*(#[\da-f]{6})/i.exec(tokens)?.[1]
const ink = /<svg\b[^>]*\bfill="(#[\da-f]{6})"/i.exec(svg)?.[1]
if (!/^#[\da-f]{6}$/i.test(background ?? '') || !ink) {
  throw new Error('The SVG root fill and icon background must be six-digit hex colours.')
}

const outputs = [{ file: 'og-image.png', width: 1200, height: 630, span: 630 }]
if (process.argv.includes('--icons')) {
  outputs.push(
    { file: 'favicon.png', width: 32, height: 32, span: 30 },
    { file: 'apple-touch-icon.png', width: 180, height: 180, span: 150 },
    { file: 'pwa-192x192.png', width: 192, height: 192, span: 160 },
    { file: 'pwa-512x512.png', width: 512, height: 512, span: 424 },
    { file: 'pwa-maskable-512x512.png', width: 512, height: 512, span: 404, maskable: true },
    { file: 'push-badge.png', width: 48, height: 48, span: 40, badge: true },
  )
}

const browser =
  process.env.CHROME_PATH ??
  {
    win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  }[process.platform] ??
  'chromium'

// Usa l'antialiasing del navegador i manté els paths i el viewBox originals.
// Setze nivells de cobertura guarden dos píxels per byte sense portar tres canals
// de color redundants a la precache d'instal·lació.
function rasterize() {
  const dir = mkdtempSync(join(tmpdir(), 'app-icons-'))
  const page = join(dir, 'rasterize.html')
  const input = Buffer.from(svg).toString('base64')
  writeFileSync(
    page,
    `<!doctype html>
    <img id="mark" src="data:image/svg+xml;base64,${input}" alt="">
    <pre id="result"></pre>
    <script>
      window.addEventListener('load', () => {
        const image = document.getElementById('mark')
        const result = document.getElementById('result')
        if (!image.naturalWidth) return
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')
        const ratio = ${logoHeight / logoWidth}
        const output = ${JSON.stringify(outputs)}.map(({ width, height, span, maskable }) => {
          canvas.width = width
          canvas.height = height
          // En una icona retallable, span és la diagonal de tota la caixa de l'SVG.
          const w = Math.min(span / (maskable ? Math.hypot(1, ratio) : 1), width, height / ratio)
          const h = w * ratio
          ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h)
          const rgba = ctx.getImageData(0, 0, width, height).data
          let packed = ''
          for (let y = 0; y < height; y++) {
            packed += '\\0' // PNG row filter: none
            for (let x = 0; x < width; x += 2) {
              const i = (y * width + x) * 4 + 3
              const left = Math.round(rgba[i] / 17)
              const right = x + 1 < width ? Math.round(rgba[i + 4] / 17) : 0
              packed += String.fromCharCode((left << 4) | right)
            }
          }
          return btoa(packed)
        })
        result.textContent = JSON.stringify(output)
      })
    </script>`,
  )

  try {
    const html = execFileSync(
      browser,
      [
        '--headless',
        '--disable-background-networking',
        '--disable-extensions',
        `--user-data-dir=${join(dir, 'profile')}`,
        '--dump-dom',
        pathToFileURL(page).href,
      ],
      { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, timeout: 30_000 },
    )
    const result = /<pre id="result">(.+?)<\/pre>/.exec(html)?.[1]
    if (!result) throw new Error('Could not render the SVG in the browser.')
    return JSON.parse(result)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function chunk(type, data) {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(data.length, 0)
  head.write(type, 4, 'ascii')
  const tail = Buffer.alloc(4)
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0)
  return Buffer.concat([head, data, tail])
}

function writePng({ file, width, height, badge }, raw) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([4, 3, 0, 0, 0], 8) // Four-bit indexed colour

  const start = Buffer.from(background.slice(1), 'hex')
  const end = Buffer.from(ink.slice(1), 'hex')
  const palette = Buffer.alloc(16 * 3, 255)
  const transparency = Buffer.alloc(16)
  for (let level = 0; level < 16; level++) {
    transparency[level] = level * 17
    if (badge) continue
    for (let channel = 0; channel < 3; channel++) {
      palette[level * 3 + channel] = Math.round(
        start[channel] + ((end[channel] - start[channel]) * level) / 15,
      )
    }
  }

  writeFileSync(
    resolve(root, 'public', file),
    Buffer.concat([
      Buffer.from('89504e470d0a1a0a', 'hex'),
      chunk('IHDR', header),
      chunk('PLTE', palette),
      ...(badge ? [chunk('tRNS', transparency)] : []),
      chunk('IDAT', deflateSync(Buffer.from(raw, 'base64'), { level: 9 })),
      chunk('IEND', Buffer.alloc(0)),
    ]),
  )
  console.log(`public/${file}: ${width}x${height}`)
}

const coverage = rasterize()
outputs.forEach((output, i) => writePng(output, coverage[i]))
