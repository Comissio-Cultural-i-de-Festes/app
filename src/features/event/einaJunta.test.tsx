import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'

import { Torna } from './detail'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

it('un soci només hi té la fletxa; la junta, també l’eina', () => {
  const { rerender } = render(
    <MemoryRouter>
      <Torna />
    </MemoryRouter>,
  )
  expect(screen.getAllByRole('link')).toHaveLength(1)
  rerender(
    <MemoryRouter>
      <Torna eina={{ to: '/junta/esdeveniment/1', label: 'Edita' }} />
    </MemoryRouter>,
  )
  expect(screen.getByRole('link', { name: 'Edita' })).toHaveAttribute(
    'href',
    '/junta/esdeveniment/1',
  )
})
