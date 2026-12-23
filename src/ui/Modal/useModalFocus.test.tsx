import { fireEvent, render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useModalFocus } from './useModalFocus'

/** L'enrere d'Android arriba com un `close` del `CloseWatcher`. */

const vigilants: Vigilant[] = []

class Vigilant {
  onclose: (() => void) | null = null
  destroy = vi.fn()
  constructor() {
    vigilants.push(this)
  }
}

function Dialeg({ onClose }: { readonly onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null)
  useModalFocus(panel, onClose)
  return <div ref={panel} tabIndex={-1} />
}

afterEach(() => {
  vigilants.length = 0
  vi.unstubAllGlobals()
})

describe('amb CloseWatcher', () => {
  it('l’enrere tanca el diàleg, amb la funció que hi hagi ara', () => {
    vi.stubGlobal('CloseWatcher', Vigilant)
    const abans = vi.fn()
    const ara = vi.fn()
    const view = render(<Dialeg onClose={abans} />)
    view.rerender(<Dialeg onClose={ara} />)

    expect(vigilants).toHaveLength(1)
    vigilants[0]!.onclose?.()
    expect(ara).toHaveBeenCalledTimes(1)
    expect(abans).not.toHaveBeenCalled()

    view.unmount()
    expect(vigilants[0]!.destroy).toHaveBeenCalled()
  })

  it('Escape no es tracta dos cops', () => {
    vi.stubGlobal('CloseWatcher', Vigilant)
    const onClose = vi.fn()
    render(<Dialeg onClose={onClose} />)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
  })
})

it('sense CloseWatcher, Escape tanca', () => {
  const onClose = vi.fn()
  render(<Dialeg onClose={onClose} />)
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(onClose).toHaveBeenCalledTimes(1)
})
