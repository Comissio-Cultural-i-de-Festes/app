import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import type * as ApiModuleType from './api'
import type { CheckInResult, RosterRow } from './api'

type ApiModule = typeof ApiModuleType

/**
 * En una activitat de franc l'alta a mà no pot dir que algú deu diners (issue #9): les paraules han
 * de sortir de `statusWords` a `verdict.ts`, com a l'escàner.
 */

const EVENT = '00000000-0000-4000-8000-0000000000e6'
const QUI = '00000000-0000-4000-8000-0000000000d6'

const RESULTAT: CheckInResult = {
  status: 'ok_walkin_review',
  user_id: QUI,
  nombre: 'November',
  escola: 'salut',
  curs: null,
  pagado: false,
  was_registered: false,
  points_awarded: 10,
}

vi.mock('react-i18next', () => ({
  // Les claus, sense traduir: el que es prova és quina frase es tria, no com
  // sona. Amb el text traduït la prova hauria de comparar castellà.
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))

vi.mock('react-router', () => ({
  useParams: () => ({ eventId: EVENT }),
  useNavigate: () => () => undefined,
  Link: ({ children }: { readonly children: ReactNode }) => <a href="#">{children}</a>,
}))

vi.mock('@/features/event/api', () => ({
  eventKeys: { one: (id: string) => ['event', id] as const },
  // Zero cèntims: no hi ha res a cobrar i la porta no ho hauria de dir.
  fetchEvent: () =>
    Promise.resolve({
      id: EVENT,
      titulo: 'Quiz inventat',
      precio_cents: 0,
      starts_at: '2026-10-17T19:00:00Z',
    }),
}))

const LLISTA: RosterRow[] = [
  {
    user_id: QUI,
    nombre: 'November',
    escola: 'salut',
    curs: null,
    estado: null,
    pagado: null,
    checked_in: false,
  },
]

vi.mock('./api', async (importOriginal) => {
  const real = await importOriginal<ApiModule>()
  return {
    ...real,
    fetchRoster: () => Promise.resolve(LLISTA),
    scan: () => Promise.resolve(RESULTAT),
    flushQueue: () => Promise.resolve({ sent: 0, left: 0 }),
  }
})

const { ManualScreen } = await import('./ManualScreen')

function munta(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ManualScreen />
    </QueryClientProvider>,
  )
}

describe('l’alta pel nom a una activitat de franc', () => {
  it('no diu que ningú deu res quan no hi ha res a deure', async () => {
    munta()

    // Qui no està apuntat no surt a la llista de sortida: es busca pel nom,
    // que és per a què serveix aquesta pantalla.
    const cerca = await screen.findByRole('searchbox')
    fireEvent.change(cerca, { target: { value: 'November' } })

    const boto = await screen.findByRole('button', { name: /November/ })
    fireEvent.click(boto)

    const tira = await waitFor(() => {
      const el = document.querySelector('[role="status"]')
      if (el === null) throw new Error('encara no hi ha la tira de l’últim fitxat')
      return el
    })

    // A zero cèntims toca la frase sense diners.
    expect(tira.textContent).toContain('scanner.okWalkinReviewFree')
  })

  // La fila tocada repeteix el veredicte i també ha de callar els diners.
  it('ni ho diu la fila que s’acaba de tocar', async () => {
    munta()

    const cerca = await screen.findByRole('searchbox')
    fireEvent.change(cerca, { target: { value: 'November' } })

    const boto = await screen.findByRole('button', { name: /November/ })
    fireEvent.click(boto)

    await waitFor(() => {
      expect(boto.textContent).toContain('scanner.okWalkinReviewFree')
    })
    // La clau de diners és prefix de la de franc, o sigui que `not.toContain`
    // no serviria: el que no hi pot ser és `scanner.okWalkinReview` tot sol.
    expect(boto.textContent).not.toMatch(/scanner\.okWalkinReview(?![A-Za-z])/)
  })
})
