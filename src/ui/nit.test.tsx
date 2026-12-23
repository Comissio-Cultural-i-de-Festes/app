import { render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { useNit } from './nit'

/** La nit s'acaba quan no la demana ningú, i no quan se'n va el primer. */

function Dark({ on = true }: { readonly on?: boolean }) {
  useNit(on)
  return null
}

const tema = () => document.documentElement.dataset.tema
const bar = () => document.querySelector('meta[name="theme-color"]')?.getAttribute('content')

beforeEach(() => {
  document.head.innerHTML = '<meta name="theme-color" content="#ffffff" />'
  document.documentElement.style.setProperty('--ds-bg-app', 'oklch(0.984 0.015 81)')
})
afterEach(() => {
  document.head.innerHTML = ''
  document.documentElement.style.cssText = ''
})

it('dura mentre algú la demana', () => {
  const lobby = render(<Dark />)
  const scanner = render(<Dark />)
  expect(tema()).toBe('nit')
  scanner.unmount()
  expect(tema()).toBe('nit')
  lobby.unmount()
  expect(tema()).toBeUndefined()
})

it('i segueix la condició', () => {
  const { rerender } = render(<Dark on={false} />)
  expect(tema()).toBeUndefined()
  rerender(<Dark on />)
  expect(tema()).toBe('nit')
  rerender(<Dark on={false} />)
  expect(tema()).toBeUndefined()
})

it('la barra d’estat porta el color del fons', () => {
  render(<Dark />)
  expect(bar()).toBe('oklch(0.984 0.015 81)')
})
