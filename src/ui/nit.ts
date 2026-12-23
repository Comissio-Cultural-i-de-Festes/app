import { useLayoutEffect } from 'react'

/**
 * Quin dels dos temes toca, a l'arrel (`:root[data-tema='nit']`). La càmera i les fotos
 * a pantalla sencera sempre són fosques. La resta segueix el que s'ha triat al perfil
 * i, sense triar res, el mòbil.
 *
 * `public/tema.js` fa la primera tria abans de pintar res: si canvia una regla d'aquí,
 * ha de canviar allà.
 */

export const TEMA_KEY = 'comi.tema'
export const TEMES = ['auto', 'dia', 'nit'] as const
export type Tema = (typeof TEMES)[number]

const MOBIL_FOSC = '(prefers-color-scheme: dark)'

// Es compten: tancar l'escàner no ha d'encendre el rebedor.
const demanen = new Set<symbol>()

function llegeix(): Tema {
  try {
    const raw = localStorage.getItem(TEMA_KEY)
    return raw === 'dia' || raw === 'nit' ? raw : 'auto'
  } catch {
    return 'auto'
  }
}

// En una variable i no llegit cada vegada: sense magatzem, la tria val fins que es tanca.
let triat = llegeix()

function mobilFosc(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(MOBIL_FOSC).matches
}

function esNit(): boolean {
  if (demanen.size > 0) return true
  return triat === 'auto' ? mobilFosc() : triat === 'nit'
}

function apply(): void {
  const root = document.documentElement
  if (esNit()) root.dataset.tema = 'nit'
  else delete root.dataset.tema
  // La barra d'estat d'Android i la del navegador, del color del fons que hi ha
  // ara. El del manifest és el de dia i només val per a la pantalla d'arrencada.
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', getComputedStyle(root).getPropertyValue('--ds-bg-app').trim())
}

/** Fosc mentre el component hi és, triï el que triï cadascú. */
export function useNit(): void {
  useLayoutEffect(() => {
    const me = Symbol('nit')
    demanen.add(me)
    apply()
    return () => {
      demanen.delete(me)
      apply()
    }
  }, [])
}

export function temaTriat(): Tema {
  return triat
}

export function triaTema(tema: Tema): void {
  triat = tema
  try {
    if (tema === 'auto') localStorage.removeItem(TEMA_KEY)
    else localStorage.setItem(TEMA_KEY, tema)
  } catch {
    // Sense magatzem es torna a triar el pròxim cop.
  }
  apply()
}

/** En arrencar, i cada cop que el mòbil canvia sol de clar a fosc. */
export function segueixElMobil(): void {
  apply()
  if (typeof window.matchMedia !== 'function') return
  window.matchMedia(MOBIL_FOSC).addEventListener('change', apply)
}
