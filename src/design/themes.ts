/**
 * Els dos temes de `tokens.css`, llegits com a text.
 *
 * Per als tests que vetllen pels colors. Des de disc i no importats: `?raw`
 * sobre un full d'estil torna buit quan el plugin de Tailwind ja és dins del
 * procés de build.
 */

export type Theme = 'dia' | 'nit'

export interface Oklch {
  readonly l: number
  readonly c: number
  readonly h: number
}

function block(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`)
  if (start === -1) throw new Error(`${selector} not found in tokens.css`)
  return css.slice(start, css.indexOf('\n}', start))
}

export function themes(css: string): Record<Theme, string> {
  return { dia: block(css, ':root'), nit: block(css, ":root[data-tema='nit']") }
}

/** `--ds-name` en un tema, o el compartit quan la nit no el canvia. */
export function valueOf(css: string, theme: Theme, name: string): string {
  const both = themes(css)
  const find = (text: string) => new RegExp(`--ds-${name}:\\s*([^;]+);`).exec(text)?.[1]?.trim()
  const raw = find(both[theme]) ?? find(both.dia)
  if (raw === undefined) throw new Error(`--ds-${name} not found in tokens.css`)
  const ref = /^var\(--ds-([\w-]+)\)$/.exec(raw)?.[1]
  return ref === undefined ? raw : valueOf(css, theme, ref)
}

export function oklchOf(css: string, theme: Theme, name: string): Oklch {
  const raw = valueOf(css, theme, name)
  const m = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(raw)
  if (m === null) throw new Error(`--ds-${name} is not an oklch() literal: ${raw}`)
  return { l: Number(m[1]), c: Number(m[2]), h: Number(m[3]) }
}

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const linear = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)

/** Lluminància relativa WCAG del valor d'un token, retallada a sRGB
 *  com ho faria una pantalla. */
export function luminance(raw: string): number {
  const hex = /^#([0-9a-f]{6})$/i.exec(raw)?.[1]
  if (hex !== undefined) {
    const [r, g, b] = [0, 2, 4].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255))
    return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0)
  }
  const m = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(raw)
  if (m === null) throw new Error(`cannot measure ${raw}`)
  const [L, C, H] = [Number(m[1]), Number(m[2]), (Number(m[3]) * Math.PI) / 180]
  const [a, b] = [C * Math.cos(H), C * Math.sin(H)]
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const k = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return (
    0.2126 * clamp(4.0767416621 * l - 3.3077115913 * k + 0.2309699292 * s) +
    0.7152 * clamp(-1.2684380046 * l + 2.6097574011 * k - 0.3413193965 * s) +
    0.0722 * clamp(-0.0041960863 * l - 0.7034186147 * k + 1.707614701 * s)
  )
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}
