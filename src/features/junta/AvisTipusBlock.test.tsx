import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import type * as AvisosApi from './avisosApi'
import { AvisTipusBlock } from './AvisTipusBlock'

const saveAvisTipus = vi.fn<(row: unknown) => Promise<void>>().mockResolvedValue()

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { resolvedLanguage: 'ca', exists: () => false },
  }),
}))
vi.mock('./avisosApi', async (original) => ({
  ...(await original<typeof AvisosApi>()),
  fetchAvisTipus: () => Promise.resolve([]),
  saveAvisTipus: (row: unknown) => saveAvisTipus(row),
}))

it('per afegir un tipus només cal el nom: la clau en surt sola', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AvisTipusBlock />
    </QueryClientProvider>,
  )
  const nom = await screen.findByRole('textbox', { name: 'junta.config.avisos.newEtiqueta' })
  fireEvent.change(nom, { target: { value: 'Música massa alta' } })
  fireEvent.click(screen.getByRole('button', { name: 'junta.config.avisos.newCta' }))

  await waitFor(() =>
    expect(saveAvisTipus).toHaveBeenCalledWith(
      expect.objectContaining({ clau: 'musica_massa_alta', etiqueta: 'Música massa alta' }),
    ),
  )
})
