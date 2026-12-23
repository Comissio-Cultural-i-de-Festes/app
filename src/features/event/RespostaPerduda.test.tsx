import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { setAnswer } from '@/features/home/api'
import type * as HomeApi from '@/features/home/api'
import { emptySummary } from '@/features/home/summary'
import { UserIdContext } from '@/features/session/context'
import type { EventRow } from '@/lib/schema'

import { Resposta } from './Resposta'
import { RespostaPerduda } from './RespostaPerduda'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, vars?: { titol?: string }) =>
      vars?.titol === undefined ? key : `${key} ${vars.titol}`,
    i18n: { resolvedLanguage: 'ca' },
  }),
}))
vi.mock('@/features/home/api', async (original) => ({
  ...(await original<typeof HomeApi>()),
  setAnswer: vi.fn(),
}))

const EVENT = { id: 'e1', titulo: 'Festa Alfa', tipo: 'fiesta', puntos: 0 } as EventRow

// Un sol client per a tot el fitxer, perquè els ids de mutació no es repeteixin
const client = new QueryClient()
afterEach(() => {
  client.clear()
})

function Pantalles() {
  const [fitxa, setFitxa] = useState(true)
  return (
    <>
      <RespostaPerduda />
      <button
        onClick={() => {
          setFitxa(!fitxa)
        }}
      >
        canvia
      </button>
      {fitxa ? (
        <Resposta
          event={EVENT}
          summary={emptySummary('e1')}
          left={null}
          answers="known"
          onRetry={() => undefined}
        />
      ) : null}
    </>
  )
}

function obre() {
  let falla!: () => void
  vi.mocked(setAnswer).mockReturnValue(
    new Promise((_, reject) => {
      falla = () => {
        reject(new Error('boom'))
      }
    }),
  )
  render(
    <QueryClientProvider client={client}>
      <UserIdContext.Provider value="alfa">
        <MemoryRouter>
          <Pantalles />
        </MemoryRouter>
      </UserIdContext.Provider>
    </QueryClientProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: /actions\.yes/ }))
  return () => {
    falla()
  }
}
const canvia = () => fireEvent.click(screen.getByText('canvia'))
const avis = () => screen.findByText('tires.perduda Festa Alfa')

it('si falla quan ja s’és en una altra pantalla, es diu allà i amb el nom del pla', async () => {
  const falla = obre()
  await waitFor(() => {
    expect(setAnswer).toHaveBeenCalled()
  })
  canvia()
  falla()
  expect(await avis()).toBeInTheDocument()
  fireEvent.click(screen.getByText('checkin.failed.ok'))
  await waitFor(() => {
    expect(screen.queryByText('tires.perduda Festa Alfa')).not.toBeInTheDocument()
  })
})

it('si falla amb les tires a la vista ho diuen elles, i en marxar no es repeteix', async () => {
  const falla = obre()
  falla()
  await waitFor(() => {
    expect(screen.getAllByRole('alert')).toHaveLength(2)
  })
  expect(screen.queryByText('tires.perduda Festa Alfa')).not.toBeInTheDocument()
  canvia()
  expect(screen.queryByText('tires.perduda Festa Alfa')).not.toBeInTheDocument()
})

it('en tornar al pla, la tira encara penja', async () => {
  obre()
  await waitFor(() => {
    expect(screen.getByRole('button', { name: /actions\.yes/ })).toHaveAttribute('data-pendent')
  })
  canvia()
  canvia()
  expect(screen.getByRole('button', { name: /actions\.yes/ })).toHaveAttribute('data-pendent')
})
