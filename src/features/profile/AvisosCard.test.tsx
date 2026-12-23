import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type * as AvisosApi from '@/features/junta/avisosApi'
import { formatDayMonth, formatMonthYear } from '@/i18n/format'

import { AvisosCard } from './AvisosCard'

/**
 * Dos avisos separats un any no es poden pintar iguals: la lectura no té data final. Les dates es
 * calculen des d'avui, perquè els rellotges falsos pengen `findBy*`.
 */

/** Migdia, perquè restar un any no travessi cap canvi d'hora ni cap mitjanit. */
function faDies(dies: number): Date {
  const d = new Date()
  d.setUTCHours(12, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() - dies)
  return d
}

const NOU = faDies(90)
const VELL = new Date(NOU.getTime())
VELL.setFullYear(VELL.getFullYear() - 1)

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { resolvedLanguage: 'ca', exists: () => false },
  }),
}))

vi.mock('@/features/ranking/useRanking', () => ({
  // Com la pantalla dels períodes: `fins_a` null i un `des_de` vell.
  useCurs: () => ({ des_de: '2020-09-01T00:00:00Z', fins_a: null, llest: true }),
}))

vi.mock('@/features/junta/avisosApi', async (original) => {
  const real = await original<typeof AvisosApi>()
  return {
    ...real,
    fetchAvisos: (...args: unknown[]) => {
      demanat.push(args)
      return Promise.resolve(FILES)
    },
    fetchAvisTipus: () => Promise.resolve([]),
  }
})

const demanat: unknown[][] = []

const SOCI = '00000000-0000-4000-8000-0000000000a1'

const FILES: AvisosApi.AvisRow[] = [
  {
    id: '00000000-0000-4000-8000-0000000000b2',
    user_id: SOCI,
    tipus: 'greu',
    gravetat: 3,
    nota: 'Va deixar la sala oberta',
    event_id: null,
    created_by: null,
    created_at: NOU.toISOString(),
    validat_at: NOU.toISOString(),
    punts: -25,
    retirat_at: null,
    retirat_nota: null,
    mesura_presa: null,
    points_log: { puntos: -25 },
  },
  {
    id: '00000000-0000-4000-8000-0000000000b3',
    user_id: SOCI,
    tipus: 'greu',
    gravetat: 3,
    nota: 'Se’n va anar amb les claus',
    event_id: null,
    created_by: null,
    created_at: VELL.toISOString(),
    validat_at: VELL.toISOString(),
    punts: -25,
    retirat_at: null,
    retirat_nota: null,
    mesura_presa: null,
    points_log: { puntos: -25 },
  },
]

function munta() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <AvisosCard userId={SOCI} />
    </QueryClientProvider>,
  )
}

describe('AvisosCard', () => {
  it('no pinta el mateix per a dos avisos separats un any just', async () => {
    // El forat, dit primer: amb dia i mes sols, les dues files són la mateixa
    // cadena. Si això deixés de ser cert, la prova de sota seria vàcua.
    expect(formatDayMonth(NOU, 'ca')).toBe(formatDayMonth(VELL, 'ca'))

    munta()
    await screen.findByText('Va deixar la sala oberta')

    expect(screen.getByText(formatDayMonth(NOU, 'ca'))).toBeInTheDocument()
    expect(screen.getByText(formatMonthYear(VELL, 'ca'))).toBeInTheDocument()
    // I només una: si les dues filessin amb dia i mes, n'hi hauria dues.
    expect(screen.queryAllByText(formatDayMonth(NOU, 'ca'))).toHaveLength(1)
  })
})

describe('AvisosCard, i els proposats', () => {
  it('demana només els validats, també quan qui mira el perfil és de la junta', async () => {
    // La política amaga els proposats a un soci però no a la junta: la lectura els ha de treure
    // (migració 93).
    demanat.length = 0
    munta()
    await screen.findByText('Va deixar la sala oberta')
    expect(demanat.at(-1)?.[3]).toBe(true)
  })
})
