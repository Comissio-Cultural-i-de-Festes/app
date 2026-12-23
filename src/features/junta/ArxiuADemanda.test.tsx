import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { ArxiuADemanda } from './ArxiuADemanda'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

const chunk = vi.hoisted(() => ({ arrives: false }))
vi.mock('./Arxiu', () => ({
  get Arxiu() {
    if (!chunk.arrives) throw new TypeError('Failed to fetch dynamically imported module')
    return () => <p>els avisos</p>
  },
}))

it('si el tros no arriba ho diu, i el botó el torna a demanar', async () => {
  render(<ArxiuADemanda />)
  const retry = await screen.findByRole('button', { name: 'actions.retry' })
  expect(screen.getByText('junta.home.arxiuFailed')).toBeInTheDocument()

  chunk.arrives = true
  fireEvent.click(retry)
  expect(await screen.findByText('els avisos')).toBeInTheDocument()
})
