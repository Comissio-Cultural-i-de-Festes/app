import { render } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'

import type { EventRow } from '@/lib/schema'

import { Destapa, Full, Tapat } from './Tapat'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, vars?: Record<string, unknown>) =>
      vars === undefined ? key : `${key} ${Object.values(vars).join(' ')}`,
    i18n: { resolvedLanguage: 'ca' },
  }),
}))

// La fila sencera, com la passen les pantalles.
const PLA = {
  id: 'e1',
  starts_at: '2098-12-01T21:00:00Z',
  titulo: 'Festa Secreta',
  ubicacion: 'Sala Amagada',
  precio_cents: 1234,
  teaser: 'Porta banyador',
  reveal_at: '2026-12-24T18:00:00Z',
} as EventRow

const SECRETS = /Festa Secreta|Sala Amagada|12[,.]34|1234/

beforeEach(() => {
  localStorage.clear()
  // Amb la pestanya amagada el full de `Destapa` encara no cau
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
})

it.each([
  ['Tapat', <Tapat key="t" event={PLA} as="h1" />],
  ['Full', <Full key="f" event={PLA} />],
  ['Destapa', <Destapa key="d" event={PLA} />],
])('%s no pinta mai el títol, el lloc ni el preu', (_nom, element) => {
  const { container } = render(element)
  expect(container).toHaveTextContent('Porta banyador')
  expect(container.innerHTML).not.toMatch(SECRETS)
})
