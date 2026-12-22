import { createEvent, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Tires } from './Tires'

/**
 * Tocar i estirar fan el mateix, i pujar la pantalla des de sobre d'una tira no
 * en fa cap de les dues.
 */

const tires = [
  { id: 'si', text: 'Hi vaig', feta: 'La tens tu' },
  { id: 'no', text: 'No puc', feta: 'No hi vas' },
]

function pinta(extra: Partial<Parameters<typeof Tires>[0]> = {}) {
  const onTria = vi.fn()
  render(
    <Tires
      nom="Hi vens?"
      tinta="vermell"
      tires={tires}
      feta={null}
      enviant={null}
      espera="Un moment…"
      onTria={onTria}
      {...extra}
    />,
  )
  return { onTria, si: screen.getByRole('button', { name: /Hi vaig/ }) }
}

const dit = (node: Element, x: number, y: number) => {
  const e = createEvent.touchMove(node, { touches: [{ clientX: x, clientY: y }], cancelable: true })
  fireEvent(node, e)
  return e
}
const toca = (node: Element) => {
  fireEvent.touchStart(node, { touches: [{ clientX: 100, clientY: 100 }] })
}

describe('arrencar una tira', () => {
  it('tocant-la', () => {
    const { onTria, si } = pinta()
    fireEvent.click(si)
    expect(onTria).toHaveBeenCalledExactlyOnceWith('si')
  })

  it('estirant-la prou cap avall, una sola vegada encara que hi hagi un clic després', () => {
    const { onTria, si } = pinta()
    toca(si)
    expect(dit(si, 101, 112).defaultPrevented).toBe(true)
    dit(si, 102, 160)
    fireEvent.touchEnd(si)
    fireEvent.click(si, { detail: 1 })
    expect(onTria).toHaveBeenCalledExactlyOnceWith('si')
  })

  it('i no si es deixa anar abans d’hora', () => {
    const { onTria, si } = pinta()
    toca(si)
    dit(si, 100, 112)
    dit(si, 100, 125)
    fireEvent.touchEnd(si)
    fireEvent.click(si, { detail: 1 })
    expect(onTria).not.toHaveBeenCalled()
  })

  it('i una estirada que no arriba no es menja el Retorn següent', () => {
    const { onTria, si } = pinta()
    toca(si)
    dit(si, 100, 112)
    fireEvent.touchEnd(si)
    fireEvent.click(si, { detail: 0 })
    expect(onTria).toHaveBeenCalledExactlyOnceWith('si')
  })

  it('pujar la pantalla des d’una tira és pujar la pantalla', () => {
    const { onTria, si } = pinta()
    toca(si)
    expect(dit(si, 100, 80).defaultPrevented).toBe(false)
    expect(dit(si, 100, 40).defaultPrevented).toBe(false)
    fireEvent.touchEnd(si)
    expect(onTria).not.toHaveBeenCalled()
  })
})

describe('amb la pàgina baixada', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('baixar el dit des d’una tira és tornar amunt, i no contestar', () => {
    vi.stubGlobal('scrollY', 280)
    const { onTria, si } = pinta()
    toca(si)
    expect(dit(si, 100, 112).defaultPrevented).toBe(false)
    expect(dit(si, 100, 300).defaultPrevented).toBe(false)
    fireEvent.touchEnd(si)
    expect(onTria).not.toHaveBeenCalled()
    // Tocar-la segueix valent.
    fireEvent.click(si)
    expect(onTria).toHaveBeenCalledExactlyOnceWith('si')
  })
})

describe('el que diu cada tira', () => {
  it('mentre s’envia, cap no es pot tocar i cap no està feta', () => {
    const { onTria, si } = pinta({ enviant: 'si' })
    expect(si).toHaveAttribute('aria-disabled', 'true')
    si.focus()
    expect(si).toHaveFocus()
    expect(si).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('group')).toHaveAttribute('aria-busy', 'true')
    fireEvent.click(si)
    expect(onTria).not.toHaveBeenCalled()
  })

  it('l’arrencada diu què vol dir i no es torna a enviar', () => {
    const { onTria, si } = pinta({ feta: 'si' })
    expect(si).toHaveAttribute('aria-pressed', 'true')
    expect(si).toHaveAccessibleName(/Hi vaig.*La tens tu/)
    fireEvent.click(si)
    expect(onTria).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /No puc/ }))
    expect(onTria).toHaveBeenCalledExactlyOnceWith('no')
  })
})
