import { fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { expect, it } from 'vitest'

import { useModalFocus } from './useModalFocus'

function Full() {
  const ref = useRef<HTMLDivElement>(null)
  useModalFocus(ref, tanca)
  return (
    <div ref={ref} tabIndex={-1} data-testid="full">
      <button>primer</button>
      <button>ultim</button>
    </div>
  )
}
const tanca = () => undefined

it('des del fons del panell, el tabulador es queda a dins', () => {
  render(<Full />)
  const full = screen.getByTestId('full')
  full.focus()
  fireEvent.keyDown(full, { key: 'Tab', shiftKey: true })
  expect(screen.getByText('ultim')).toHaveFocus()
  full.focus()
  fireEvent.keyDown(full, { key: 'Tab' })
  expect(screen.getByText('primer')).toHaveFocus()
})
