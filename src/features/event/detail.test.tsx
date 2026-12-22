import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { Qui } from './detail'

/**
 * Mentre una estada dura, la fitxa no pot dir que ja ha passat, i abans de
 * començar no pot dir res que l'app no sàpiga.
 */

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

describe('qui hi va', () => {
  const base = { faces: [], noms: [], going: 16, left: 4, total: 20, waiting: 0 } as const

  it('abans de començar, la gent i les places que queden', () => {
    render(<Qui {...base} phase="upcoming" />)
    expect(screen.getByText(/event\.whoComes.*event\.left/)).toBeInTheDocument()
  })

  it('en curs, en present i sense places per agafar', () => {
    render(<Qui {...base} phase="live" />)
    expect(screen.getByText(/event\.whoComes/)).toBeInTheDocument()
    expect(screen.queryByText(/event\.left|paret\.record/)).not.toBeInTheDocument()
  })

  it('acabada, en passat', () => {
    render(<Qui {...base} phase="over" />)
    expect(screen.getByText('paret.record')).toBeInTheDocument()
  })

  it('ple, diu si hi ha cua', () => {
    render(<Qui {...base} left={0} waiting={3} phase="upcoming" />)
    expect(screen.getByText(/event\.full\. event\.fullWithQueue/)).toBeInTheDocument()
  })

  it('la cua, només a qui li cal: ni a qui ja té plaça ni comptant-se a si mateix', () => {
    const { container, rerender } = render(
      <Qui {...base} left={0} waiting={3} mine="si" phase="upcoming" />,
    )
    expect(container).not.toHaveTextContent('event.fullWithQueue')
    expect(container).toHaveTextContent('event.full.')
    rerender(<Qui {...base} left={0} waiting={3} mine="espera" davant={2} phase="upcoming" />)
    expect(container).toHaveTextContent('event.queueAhead')
    rerender(<Qui {...base} left={0} waiting={1} mine="espera" davant={0} phase="upcoming" />)
    expect(container).not.toHaveTextContent(/queue/i)
    rerender(<Qui {...base} left={0} waiting={null} phase="upcoming" />)
    expect(container).not.toHaveTextContent(/queue/i)
  })

  it('sense saber quanta gent hi va no inventa cap número', () => {
    const { container } = render(<Qui {...base} going={0} left={null} phase="upcoming" />)
    expect(container).toBeEmptyDOMElement()
  })
})
