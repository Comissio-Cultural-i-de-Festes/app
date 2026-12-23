import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { EventPreview, type PreviewData } from './EventPreview'

/**
 * Programar una destapada deixa l'editor lliure per inspeccionar els dos
 * retalls de soci, mentre la previsualització tapada en omet el contingut
 * privat.
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))

const DATA: PreviewData = {
  tipo: 'fiesta',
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
  puntos: 5,
  abast: 'comi',
  revealAt: new Date('2099-01-01T12:00:00Z'),
  hidden: true,
}

describe('la previsualització de la portada', () => {
  it('distingeix els dos retalls i deixa comparar la versió revelada', () => {
    const { container } = render(<EventPreview data={DATA} onClose={vi.fn()} />)
    expect(screen.getByRole('heading', { name: 'paret.covered' })).toBeInTheDocument()
    expect(screen.queryByText(DATA.titulo)).not.toBeInTheDocument()
    expect(screen.queryByText(DATA.ubicacion)).not.toBeInTheDocument()
    expect(container.querySelector('img')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'junta.form.previewAfterReveal' }))
    expect(screen.getByRole('heading', { name: DATA.titulo })).toBeInTheDocument()
    expect(screen.getByText(DATA.ubicacion)).toBeInTheDocument()
    expect(container.querySelector('img')).toHaveAttribute('src', DATA.coverUrl)
    expect(container.querySelector('.cartell-fitxa')).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'nav.home' }))
    // El gran i el petit: són els dos llocs de la paret on pot caure.
    expect(container.querySelectorAll('img')).toHaveLength(2)
    expect(container.querySelector('.cartell-gran')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'nav.home' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: 'junta.form.previewBeforeReveal' }))
    expect(screen.getByRole('heading', { name: 'paret.covered' })).toBeInTheDocument()
    expect(container.querySelector('img')).toBeNull()
  })

  it('tanca el diàleg amb Escape i recupera el focus del formulari', () => {
    const onClose = vi.fn()
    render(<button type="button">Obre</button>)
    const opener = screen.getByRole('button', { name: 'Obre' })
    opener.focus()
    const preview = render(<EventPreview data={DATA} onClose={onClose} />)

    expect(screen.getByRole('button', { name: 'nav.home' })).toHaveFocus()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()

    preview.unmount()
    expect(opener).toHaveFocus()
  })
})

describe('la previsualització d’una reunió', () => {
  it('és la nota, sense cartell ni preu', () => {
    const { container } = render(
      <EventPreview
        data={{ ...DATA, tipo: 'reunio', hidden: false, puntos: 0, abast: 'junta' }}
        onClose={vi.fn()}
      />,
    )

    expect(screen.getByRole('heading', { name: DATA.titulo })).toBeInTheDocument()
    expect(screen.getByText('meeting.noPoints')).toBeInTheDocument()
    expect(screen.queryByText('event.facts.price')).toBeNull()
    expect(container.querySelector('img')).toBeNull()
    expect(screen.queryByRole('button', { name: 'nav.home' })).toBeNull()
  })
})
