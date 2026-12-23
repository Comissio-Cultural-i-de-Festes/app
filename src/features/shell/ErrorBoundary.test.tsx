import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ErrorBoundary } from './ErrorBoundary'

/**
 * Un tros de codi que no ha arribat recarrega sol un cop; qualsevol altre error no, per no entrar
 * en bucle.
 */

function Peta({ amb }: { readonly amb: Error }): never {
  throw amb
}

const RELOADED = 'comi.chunk.reloaded'

let reload: ReturnType<typeof vi.fn>

beforeEach(() => {
  sessionStorage.clear()
  reload = vi.fn()
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...window.location, reload },
  })
  // React escriu l'error a la consola encara que el capturem.
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ErrorBoundary', () => {
  it('deixa passar el que funciona', () => {
    render(
      <ErrorBoundary>
        <p>tot bé</p>
      </ErrorBoundary>,
    )
    expect(screen.getByText('tot bé')).toBeInTheDocument()
  })

  it('un tros que no ha arribat recarrega sol', () => {
    render(
      <ErrorBoundary>
        <Peta amb={new Error('Failed to fetch dynamically imported module: /assets/x.js')} />
      </ErrorBoundary>,
    )
    expect(reload).toHaveBeenCalledTimes(1)
    expect(sessionStorage.getItem(RELOADED)).toBe('1')
  })

  // Sense això, un tros que falla per falta de cobertura recarregaria en bucle.
  it('però només una vegada', () => {
    sessionStorage.setItem(RELOADED, '1')
    render(
      <ErrorBoundary>
        <Peta amb={new Error('error loading dynamically imported module')} />
      </ErrorBoundary>,
    )
    expect(reload).not.toHaveBeenCalled()
    expect(screen.getByText(/versió nova|versión nueva|new version/i)).toBeInTheDocument()
  })

  // Sense xarxa, recarregar no porta el tros i perd el perfil, i amb ell el camí a l'escàner.
  it('sense xarxa, un tros que no ha arribat no recarrega: ho diu', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    render(
      <ErrorBoundary>
        <Peta amb={new Error('Failed to fetch dynamically imported module: /assets/x.js')} />
      </ErrorBoundary>,
    )
    expect(reload).not.toHaveBeenCalled()
    expect(sessionStorage.getItem(RELOADED)).toBeNull()
    expect(screen.getByText(/sense cobertura|sin cobertura|no signal/i)).toBeInTheDocument()
    expect(screen.getByRole('button')).toHaveTextContent(
      /torna-ho a provar|inténtalo otra vez|try again/i,
    )
  })

  it('i un error qualsevol no recarrega, només ho diu', () => {
    render(
      <ErrorBoundary>
        <Peta amb={new Error('cannot read properties of undefined')} />
      </ErrorBoundary>,
    )
    expect(reload).not.toHaveBeenCalled()
    expect(screen.getByRole('button')).toBeInTheDocument()
  })
})
