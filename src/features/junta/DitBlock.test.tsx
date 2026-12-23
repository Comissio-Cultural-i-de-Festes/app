import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'

import { diuEnTornar } from './dit'
import { DitBlock } from './DitBlock'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

const obre = () =>
  render(
    <MemoryRouter>
      <DitBlock />
    </MemoryRouter>,
  )

it('ho diu un sol cop, amb l’enllaç', () => {
  diuEnTornar({ text: 'Publicat', to: '/esdeveniment/1' })
  const primera = obre()
  expect(screen.getByRole('status')).toHaveTextContent('Publicat')
  expect(screen.getByRole('link')).toHaveAttribute('href', '/esdeveniment/1')
  primera.unmount()
  obre()
  expect(screen.queryByRole('status')).toBeNull()
})

it('porta la vista fins al missatge', async () => {
  const scroll = vi.fn()
  Element.prototype.scrollIntoView = scroll
  diuEnTornar({ text: 'Publicat' })
  obre()
  await waitFor(() => expect(scroll).toHaveBeenCalled())
})
