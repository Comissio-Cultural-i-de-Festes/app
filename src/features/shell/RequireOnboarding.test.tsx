import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { rememberReturn, takeReturn } from '@/features/entry/returnTo'

import { RequireOnboarding } from './RequireOnboarding'

/**
 * La porta del primer cop, amb el perfil que no arriba.
 *
 * Els dos casos que la deixaven a «Un segon…» per sempre: el perfil que falla
 * i es torna a demanar en muntar la pantalla de dins, i el que es queda en
 * pausa sense xarxa.
 */

const known = vi.hoisted(() => ({ current: false }))
vi.mock('./useStartPrefetch', () => ({ useStartPrefetch: () => known.current }))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))

interface Fake {
  data: unknown
  error: unknown
  isError: boolean
  status: 'pending' | 'error' | 'success'
  fetchStatus: 'fetching' | 'paused' | 'idle'
  refetch: () => Promise<unknown>
}

const profile = vi.hoisted<{ current: unknown }>(() => ({ current: null }))

vi.mock('@/features/session/useMyProfile', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useMyProfile: () => profile.current,
}))

const base: Fake = {
  data: undefined,
  error: null,
  isError: false,
  status: 'pending',
  fetchStatus: 'fetching',
  refetch: () => Promise.resolve(),
}

function mount(at = '/') {
  return render(
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route element={<RequireOnboarding />}>
          <Route path="/" element={<p>dins</p>} />
          <Route path="/esdeveniment/:id" element={<p>fitxa</p>} />
        </Route>
        <Route path="/primer-cop" element={<p>primer cop</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  localStorage.clear()
  known.current = false
  profile.current = { ...base }
})

describe('RequireOnboarding', () => {
  it('espera mentre el perfil és a l’aire', () => {
    mount()
    expect(screen.getByText('state.loading')).toBeInTheDocument()
  })

  it('qui ja ha entrat en aquest mòbil no espera el perfil', () => {
    known.current = true
    mount()
    expect(screen.getByText('dins')).toBeInTheDocument()
  })

  it('i si el perfil arriba sense escola, va al primer cop igualment', () => {
    known.current = true
    profile.current = { ...base, data: { escola: null }, status: 'success', fetchStatus: 'idle' }
    mount()
    expect(screen.getByText('primer cop')).toBeInTheDocument()
  })

  it('sense xarxa deixa passar, com ja feia amb un error', () => {
    profile.current = { ...base, fetchStatus: 'paused' }
    mount()
    expect(screen.getByText('dins')).toBeInTheDocument()
  })

  it('un cop oberta, un perfil que es torna a demanar no la torna a tancar', () => {
    profile.current = { ...base, status: 'error', isError: true, fetchStatus: 'idle' }
    const view = mount()
    expect(screen.getByText('dins')).toBeInTheDocument()

    profile.current = { ...base }
    view.rerender(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<RequireOnboarding />}>
            <Route path="/" element={<p>dins</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText('dins')).toBeInTheDocument()
  })

  it('el perfil sense escola, quan arriba, porta al primer cop', () => {
    profile.current = { ...base, data: { escola: null }, status: 'success', fetchStatus: 'idle' }
    mount()
    expect(screen.getByText('primer cop')).toBeInTheDocument()
  })

  // Qui ve de fora ja ha contestat: la seva escola nul·la és una resposta. Si
  // no passés, la porta el tornaria a `/primer-cop` per sempre, que és el que
  // empenyia la gent a inventar-se una escola.
  it('un extern sense escola entra', () => {
    profile.current = {
      ...base,
      data: { escola: null, extern: true },
      status: 'success',
      fetchStatus: 'idle',
    }
    mount('/esdeveniment/abc')
    expect(screen.getByText('fitxa')).toBeInTheDocument()
  })

  it("deixa desada la fitxa des d'on s'ha anat al primer cop", () => {
    profile.current = { ...base, data: { escola: null }, status: 'success', fetchStatus: 'idle' }
    mount('/esdeveniment/abc')
    expect(screen.getByText('primer cop')).toBeInTheDocument()
    expect(takeReturn()).toBe('/esdeveniment/abc')
  })

  it("des de l'Inici no toca la ruta que ja hi havia desada", () => {
    rememberReturn('/esdeveniment/abc')
    profile.current = { ...base, data: { escola: null }, status: 'success', fetchStatus: 'idle' }
    mount('/')
    expect(takeReturn()).toBe('/esdeveniment/abc')
  })

  it("amb l'escola triada no desa res", () => {
    profile.current = {
      ...base,
      data: { escola: 'politecnica' },
      status: 'success',
      fetchStatus: 'idle',
    }
    mount('/esdeveniment/abc')
    expect(screen.getByText('fitxa')).toBeInTheDocument()
    expect(takeReturn()).toBeNull()
  })
})
