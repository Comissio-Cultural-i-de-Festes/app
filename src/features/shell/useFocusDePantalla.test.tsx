import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router'
import { expect, it, vi } from 'vitest'

import { ScrollToTop } from './ScrollToTop'

function Llista() {
  return (
    <main>
      <h1>Llista</h1>
      <Link to="/fitxa">Obre</Link>
    </main>
  )
}

function Fitxa() {
  const navigate = useNavigate()
  return (
    <main>
      <h1>Fitxa</h1>
      <button type="button" onClick={() => void navigate(-1)}>
        Enrere
      </button>
    </main>
  )
}

it('el focus va al títol en entrar i a l’enllaç en tornar', async () => {
  window.scrollTo = vi.fn()
  render(
    <MemoryRouter>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Llista />} />
        <Route path="/fitxa" element={<Fitxa />} />
      </Routes>
    </MemoryRouter>,
  )
  expect(document.body).toHaveFocus()
  fireEvent.click(screen.getByRole('link', { name: 'Obre' }))
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Fitxa' })).toHaveFocus())
  fireEvent.click(screen.getByRole('button', { name: 'Enrere' }))
  await waitFor(() => expect(screen.getByRole('link', { name: 'Obre' })).toHaveFocus())
})
