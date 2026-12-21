import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { EventPreview, type PreviewData } from './EventPreview'

/**
 * Scheduling a reveal leaves the editor free to inspect both member crops
 * while the covered preview omits the private content.
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

const DATA: PreviewData = {
  titulo: 'Festa Alfa',
  teaser: '',
  startsAt: null,
  endsAt: null,
  ubicacion: 'Sala Inventada',
  plazas: 20,
  precioCents: 500,
  coverUrl: '/portada-de-prova.webp',
  transport: '',
  descripcion: 'Descripció de prova',
  hidden: true,
}

describe('la previsualització de la portada', () => {
  it('distingeix els dos retalls i deixa comparar la versió revelada', () => {
    const { container } = render(<EventPreview data={DATA} locale="ca" onClose={vi.fn()} />)
    expect(screen.getByRole('heading', { name: '? ? ?' })).toBeInTheDocument()
    expect(screen.queryByText(DATA.ubicacion)).not.toBeInTheDocument()
    expect(container.querySelector('img')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'junta.form.previewAfterReveal' }))
    expect(screen.getByRole('heading', { name: DATA.titulo })).toBeInTheDocument()
    expect(screen.getByText(DATA.ubicacion)).toBeInTheDocument()
    expect(container.querySelector('img')?.parentElement).toHaveClass('h-[min(42vw,22svh,180px)]')

    fireEvent.click(screen.getByRole('button', { name: 'nav.home' }))
    const cover = container.querySelector('img')
    expect(cover).toHaveAttribute('src', DATA.coverUrl)
    expect(cover?.parentElement).toHaveClass('h-[min(49vw,25svh,210px)]')
    expect(screen.getByRole('button', { name: 'nav.home' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: 'junta.form.previewBeforeReveal' }))
    expect(screen.getByRole('heading', { name: '? ? ?' })).toBeInTheDocument()
    expect(container.querySelector('img')).toBeNull()
  })

  it('tanca el diàleg amb Escape i recupera el focus del formulari', () => {
    const onClose = vi.fn()
    render(<button type="button">Obre</button>)
    const opener = screen.getByRole('button', { name: 'Obre' })
    opener.focus()
    const preview = render(<EventPreview data={DATA} locale="ca" onClose={onClose} />)

    expect(screen.getByRole('button', { name: 'nav.home' })).toHaveFocus()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()

    preview.unmount()
    expect(opener).toHaveFocus()
  })
})
