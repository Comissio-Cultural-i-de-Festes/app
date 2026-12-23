import { readFileSync } from 'node:fs'
import { runInThisContext } from 'node:vm'

import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { contrast, valueOf } from '@/design/themes'

const TEMA_JS = readFileSync('public/tema.js', 'utf8')
const HTML = readFileSync('index.html', 'utf8')

let mobilFosc = false
let canvia: () => void = () => undefined

const tema = () => document.documentElement.dataset.tema
const meta = (name: string) =>
  document.querySelector(`meta[name="${name}"]`)?.getAttribute('content')

/** El mòdul llegeix la tria en carregar-se: cada prova n'obre un de nou. */
async function obre() {
  vi.resetModules()
  const nit = await import('./nit')
  nit.segueixElMobil()
  return nit
}

beforeEach(() => {
  mobilFosc = false
  document.head.innerHTML =
    '<meta name="color-scheme" content="light" /><meta name="theme-color" content="#ffffff" />'
  document.documentElement.style.setProperty('--ds-bg-app', 'oklch(0.984 0.015 81)')
  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return mobilFosc
    },
    addEventListener: (_: string, listener: () => void) => {
      canvia = listener
    },
  }))
})
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
  delete document.documentElement.dataset.tema
  document.head.innerHTML = ''
  document.documentElement.style.cssText = ''
})

describe('sense triar res', () => {
  it('és el del mòbil, també quan canvia amb l’app oberta', async () => {
    await obre()
    expect(tema()).toBeUndefined()
    mobilFosc = true
    canvia()
    expect(tema()).toBe('nit')
  })
})

describe('triat al perfil', () => {
  it('mana per damunt del mòbil i es recorda', async () => {
    mobilFosc = true
    const nit = await obre()
    nit.triaTema('dia')
    expect(tema()).toBeUndefined()

    const altreDia = await obre()
    expect(altreDia.temaTriat()).toBe('dia')
    expect(tema()).toBeUndefined()
  })

  it('tornar a l’automàtic no deixa rastre', async () => {
    const nit = await obre()
    nit.triaTema('nit')
    nit.triaTema('auto')
    expect(localStorage.getItem(nit.TEMA_KEY)).toBeNull()
    expect(tema()).toBeUndefined()
  })

  it('sense magatzem també canvia', async () => {
    const nit = await obre()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloquejat')
    })
    nit.triaTema('nit')
    expect(tema()).toBe('nit')
    vi.restoreAllMocks()
  })
})

describe('una pantalla que sempre és fosca', () => {
  it('ho és encara que s’hagi triat el clar, i fins que se’n va l’última', async () => {
    const nit = await obre()
    nit.triaTema('dia')
    function Fosca() {
      nit.useNit()
      return null
    }
    const rebedor = render(<Fosca />)
    const escaner = render(<Fosca />)
    expect(tema()).toBe('nit')
    escaner.unmount()
    expect(tema()).toBe('nit')
    rebedor.unmount()
    expect(tema()).toBeUndefined()
  })
})

it('la barra d’estat porta el color del fons', async () => {
  await obre()
  expect(meta('theme-color')).toBe('oklch(0.984 0.015 81)')
})

describe('la tria d’abans de pintar, a public/tema.js', () => {
  const arrenca = () => {
    runInThisContext(TEMA_JS)
  }

  it.each([
    [null, false],
    [null, true],
    ['dia', true],
    ['nit', false],
    ['brossa', true],
  ])('amb %s desat i el mòbil fosc=%s, tria el mateix que l’app', async (desat, fosc) => {
    if (desat !== null) localStorage.setItem('comi.tema', desat)
    mobilFosc = fosc
    arrenca()
    const abans = tema()
    delete document.documentElement.dataset.tema
    await obre()
    expect(abans).toBe(tema())
  })

  it('pinta la barra d’estat amb el fons de nit de tokens.css', () => {
    mobilFosc = true
    arrenca()
    const css = readFileSync('src/styles/tokens.css', 'utf8')
    expect(meta('theme-color')).toBe(valueOf(css, 'nit', 'bg-app'))
    expect(contrast(meta('theme-color') ?? '', '#ffffff')).toBeGreaterThan(15)
    expect(meta('color-scheme')).toBe('dark')
  })

  it('va després de les etiquetes que toca, i bloqueja', () => {
    const script = HTML.indexOf('<script src="/tema.js"></script>')
    expect(script).toBeGreaterThan(HTML.indexOf('name="theme-color"'))
    expect(script).toBeGreaterThan(HTML.indexOf('name="color-scheme"'))
    expect(script).toBeLessThan(HTML.indexOf('</head>'))
  })
})
