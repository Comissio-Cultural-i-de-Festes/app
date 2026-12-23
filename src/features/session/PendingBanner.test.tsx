import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { TabLayout } from '@/features/shell/TabLayout'

import { PendingNote } from './PendingNote'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('./InviteCodeSheet', () => ({ InviteCodeSheet: () => null }))
vi.mock('./useMyProfile', () => ({
  useMyProfile: () => ({ data: { estat: 'pendent' } }),
  useAccess: () => ({ pending: true, closed: true }),
}))
vi.mock('@/features/event/vol', () => ({ volant: () => false }))

function Pantalla({ to }: { readonly to: string }) {
  const navigate = useNavigate()
  return (
    <>
      <button type="button" onClick={() => void navigate(to)}>
        ves-hi
      </button>
      <PendingNote />
    </>
  )
}

const pinta = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<TabLayout />}>
          <Route path="/" element={<Pantalla to="/ranquing" />} />
          <Route path="/ranquing" element={<Pantalla to="/" />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )

const boto = () => screen.queryAllByRole('button', { name: 'pending.haveCode' })
const desplega = () => screen.queryByRole('button', { name: /pending\.expand/ })

afterEach(() => {
  localStorage.clear()
})

it('a la paret surt oberta, i el botó del codi només hi és un cop', () => {
  pinta('/')
  expect(desplega()).toBeNull()
  expect(boto()).toHaveLength(1)
  expect(screen.getByText('pending.note')).toBeInTheDocument()
})

it('fora de la paret surt plegada, es pot obrir, i tampoc no en surten dos', () => {
  pinta('/ranquing')
  expect(boto()).toHaveLength(1)
  fireEvent.click(desplega()!)
  expect(desplega()).toBeNull()
  expect(boto()).toHaveLength(1)

  // En tornar-hi des d'una altra pantalla torna a sortir plegada.
  fireEvent.click(screen.getByRole('button', { name: 'ves-hi' }))
  fireEvent.click(screen.getByRole('button', { name: 'ves-hi' }))
  expect(desplega()).not.toBeNull()
})

it('plegada a la paret, el botó de la nota hi és', () => {
  localStorage.setItem('comi.pending.collapsed', '1')
  pinta('/')
  expect(desplega()).not.toBeNull()
  expect(boto()).toHaveLength(1)
})
