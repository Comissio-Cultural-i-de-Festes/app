import { renderHook } from '@testing-library/react'
import { act } from 'react'
import { expect, it } from 'vitest'

import { type Vol, actual, posa, useVol } from './vol'

it('el cartell a l’aire no passa a la sessió següent', () => {
  const capa = renderHook(() => useVol())
  const vol = {} as Vol
  act(() => {
    posa(vol)
  })
  capa.rerender()
  expect(capa.result.current).toBe(vol)

  capa.unmount()
  expect(actual()).toBeNull()
})
