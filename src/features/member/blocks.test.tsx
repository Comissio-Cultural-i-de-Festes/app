import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '@/i18n'

/**
 * L'error i el buit s'han de distingir a cada bloc. La xarxa es talla a
 * `@/lib/supabase` per passar per `errorKey`.
 */

interface Resposta {
  data: unknown
  error: { code: string; message: string; details: string; hint: string } | null
}

/** Per nom de taula o de funció: cada bloc demana una cosa diferent. */
const respostes = new Map<string, Resposta>()

const BUIT: Resposta = { data: [], error: null }

/** 42501 és el que una política que diu que no torna, i `errorKey` el sap. */
const PETA: Resposta = {
  data: null,
  error: { code: '42501', message: 'permission denied', details: '', hint: '' },
}

vi.mock('@/lib/supabase', () => {
  // El constructor de consultes encadena i al final és un thenable. Un Proxy
  // que es torna a si mateix per a qualsevol mètode val per a totes les
  // cadenes dels quatre blocs sense haver-les d'enumerar —`.select().order()`,
  // `.select().eq().eq()`— i sense trencar-se el dia que una en guanyi una
  // baula.
  const fabrica = (nom: string): unknown => {
    const p: unknown = new Proxy(
      {},
      {
        get(_target, prop) {
          if (prop === 'then') {
            return (onFulfilled: (r: Resposta) => unknown) =>
              Promise.resolve(respostes.get(nom) ?? BUIT).then(onFulfilled)
          }
          return () => p
        },
      },
    )
    return p
  }
  return {
    supabase: { from: (taula: string) => fabrica(taula), rpc: (nom: string) => fabrica(nom) },
    rpc: (nom: string) => Promise.resolve(respostes.get(nom) ?? BUIT),
  }
})

const { MemberStandingBlock } = await import('./MemberStandingBlock')
const { MemberStreakCard } = await import('./MemberStreakCard')
const { MemberBadgesBlock } = await import('./MemberBadgesBlock')
const { Penja } = await import('@/features/profile/Penja')

const Nits = () => <Penja userId={SOCI} title="On ha estat" empty={frase('member.nights.empty')} />

const SOCI = '00000000-0000-4000-8000-00000000fb01'

/** Les frases es demanen per clau, per no dependre de l'idioma de jsdom. */
const frase = (clau: string) => i18n.t(clau)

beforeAll(async () => {
  await i18n.changeLanguage('ca')
})

function pinta(node: ReactElement) {
  const client = new QueryClient({
    // Sense reintents: una prova que espera tres tandes de rebot triga el que
    // triguen els rebots i no prova res més.
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <MemoryRouter>
      <QueryClientProvider client={client}>{node}</QueryClientProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  respostes.clear()
  // React Query escriu l'error a la consola encara que el component el pinti.
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('els punts i la posició', () => {
  it('diuen que han petat, i no que la persona s’amaga del rànquing', async () => {
    respostes.set('ranking_periods', PETA)

    pinta(<MemberStandingBlock userId={SOCI} />)

    expect(await screen.findByRole('alert')).toHaveTextContent(frase('errors.forbidden'))
    expect(screen.queryByText(frase('member.standing.hidden'))).not.toBeInTheDocument()
  })

  it('i qui de debò s’amaga ho diu sense cap avís vermell', async () => {
    respostes.set('ranking_periods', BUIT)
    respostes.set('ranking_period', BUIT)

    pinta(<MemberStandingBlock userId={SOCI} />)

    expect(await screen.findByText(frase('member.standing.hidden'))).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('la ratxa', () => {
  it('diu que ha petat, i no un zero', async () => {
    respostes.set('member_streak', PETA)

    pinta(<MemberStreakCard userId={SOCI} />)

    expect(await screen.findByRole('alert')).toHaveTextContent(frase('errors.forbidden'))
    expect(screen.queryByText('0')).not.toBeInTheDocument()
  })

  it('i una de zero de debò no surt, ni com a zero ni com a avís', async () => {
    respostes.set('member_streak', { data: { actual: 0, millor: 3 }, error: null })

    const { container } = pinta(
      <>
        <MemberStreakCard userId={SOCI} />
        <MemberBadgesBlock userId={SOCI} />
      </>,
    )

    // El bloc del costat fa de rellotge: quan ha contestat, aquest també.
    expect(await screen.findByText(frase('member.badges.empty'))).toBeInTheDocument()
    expect(container.textContent).not.toContain(frase('streak.title'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('una de viva, sí', async () => {
    respostes.set('member_streak', { data: { actual: 4, millor: 6 }, error: null })
    pinta(<MemberStreakCard userId={SOCI} />)
    expect(await screen.findByText('4')).toBeInTheDocument()
  })
})

describe('les insígnies', () => {
  it('diuen que han petat, i no que no en té cap', async () => {
    respostes.set('member_badges', PETA)

    pinta(<MemberBadgesBlock userId={SOCI} />)

    expect(await screen.findByRole('alert')).toHaveTextContent(frase('errors.forbidden'))
    expect(screen.queryByText(frase('member.badges.empty'))).not.toBeInTheDocument()
  })

  it('i qui de debò no en té cap ho llegeix sense cap avís', async () => {
    respostes.set('member_badges', BUIT)

    pinta(<MemberBadgesBlock userId={SOCI} />)

    expect(await screen.findByText(frase('member.badges.empty'))).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('les nits', () => {
  it('diuen que han petat, i no que no consta enlloc', async () => {
    respostes.set('attendances', PETA)

    pinta(<Nits />)

    expect(await screen.findByRole('alert')).toHaveTextContent(frase('errors.forbidden'))
    expect(screen.queryByText(frase('member.nights.empty'))).not.toBeInTheDocument()
  })

  it('i qui de debò no consta enlloc ho llegeix sense cap avís', async () => {
    respostes.set('attendances', BUIT)

    pinta(<Nits />)

    expect(await screen.findByText(frase('member.nights.empty'))).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('els quatre alhora, que és com es veuen', () => {
  it('cap dels quatre es queda mut quan tot peta', async () => {
    for (const nom of [
      'ranking_periods',
      'ranking_period',
      'member_streak',
      'member_badges',
      'attendances',
    ])
      respostes.set(nom, PETA)

    pinta(
      <>
        <MemberStandingBlock userId={SOCI} />
        <MemberStreakCard userId={SOCI} />
        <MemberBadgesBlock userId={SOCI} />
        <Nits />
      </>,
    )

    await waitFor(() => {
      expect(screen.getAllByRole('alert')).toHaveLength(4)
    })
  })
})
