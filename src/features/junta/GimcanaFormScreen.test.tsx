import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as GimcanaApi from '@/features/gimcana/api'

// Desar el formulari sense saber què hi ha esborra les proves i les fotos.

const fetchGimcana = vi.fn()
const fetchTeams = vi.fn()
const fetchPeople = vi.fn()
const shuffleTeams = vi.fn()
const saveGimcana = vi.fn()
const navigate = vi.fn()

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('react-router', () => ({
  useParams: () => ({ id: 'e1' }),
  useNavigate: () => navigate,
  useLocation: () => ({ pathname: '/', search: '', key: 'default' }),
  Link: ({ children }: { readonly children: ReactNode }) => <a href="#">{children}</a>,
}))
vi.mock('@/features/event/api', () => ({
  eventKeys: { one: (id: string) => ['event', id] },
  fetchEvent: () => Promise.resolve(null),
}))
vi.mock('@/features/gimcana/api', async (importOriginal) => ({
  ...(await importOriginal<typeof GimcanaApi>()),
  fetchGimcana: () => fetchGimcana() as unknown,
  fetchTeams: () => fetchTeams() as unknown,
  fetchPeople: () => fetchPeople() as unknown,
  shuffleTeams: () => shuffleTeams() as unknown,
  saveGimcana: (_id: string, _mena: string, _topall: null, proves: unknown) =>
    saveGimcana(proves) as unknown,
}))

const { GimcanaFormScreen } = await import('./GimcanaFormScreen')
const { queHaPassat } = await import('./dit')

function munta() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <GimcanaFormScreen />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  fetchGimcana.mockReset()
  fetchTeams.mockReset().mockResolvedValue([])
  fetchPeople.mockReset().mockResolvedValue([])
  shuffleTeams.mockReset().mockResolvedValue({ estat: 'remenats' })
  saveGimcana.mockReset().mockResolvedValue(undefined)
  navigate.mockReset()
})

describe('el formulari de la gimcana sense saber què hi ha', () => {
  it('mentre llegeix no hi ha res per desar', () => {
    fetchGimcana.mockReturnValue(new Promise(() => undefined))
    munta()

    expect(screen.queryByRole('button', { name: 'junta.gimcana.save' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'junta.gimcana.addProva' })).toBeNull()
  })

  it('si la lectura falla, ho diu, deixa reintentar i no deixa desar', async () => {
    fetchGimcana.mockRejectedValueOnce(new Error('500')).mockResolvedValue({ estat: 'no_hi_es' })
    munta()

    await screen.findByRole('alert')
    expect(screen.queryByRole('button', { name: 'junta.gimcana.save' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'actions.retry' }))
    expect(await screen.findByRole('button', { name: 'junta.gimcana.save' })).toBeInTheDocument()
  })
})

const oberta = { estat: 'oberta', id: 'g1', mena_equips: 'sorteig', proves: [] }

describe('els equips sense haver-los llegit', () => {
  it('mentre llegeix no es poden desar els noms', async () => {
    fetchGimcana.mockResolvedValue(oberta)
    fetchTeams.mockReturnValue(new Promise(() => undefined))
    munta()

    await screen.findByText('junta.gimcana.namesTitle')
    expect(screen.queryByRole('button', { name: 'junta.gimcana.saveTeams' })).toBeNull()
  })

  it('si falla, ho diu, deixa reintentar i no deixa desar', async () => {
    fetchGimcana.mockResolvedValue(oberta)
    fetchTeams.mockRejectedValueOnce(new Error('500'))
    munta()

    await screen.findByRole('alert')
    expect(screen.queryByRole('button', { name: 'junta.gimcana.saveTeams' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'actions.retry' }))
    expect(
      await screen.findByRole('button', { name: 'junta.gimcana.saveTeams' }),
    ).toBeInTheDocument()
  })

  it('sense saber si hi ha gent repartida, remenar es pregunta', async () => {
    fetchGimcana.mockResolvedValue(oberta)
    fetchPeople.mockRejectedValue(new Error('500'))
    munta()

    fireEvent.click(await screen.findByRole('button', { name: 'junta.gimcana.shuffle' }))

    expect(screen.getByText('junta.gimcana.shuffleConfirmUnknown')).toBeInTheDocument()
    expect(shuffleTeams).not.toHaveBeenCalled()
  })
})

const desa = () => screen.getByRole('button', { name: 'junta.gimcana.save' })
const escriuProva = (text: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'junta.gimcana.addProva' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'junta.gimcana.provaLabel' }), {
    target: { value: text },
  })
}

describe('desar la gimcana', () => {
  it('sense cap prova no es pot, i es diu què falta', async () => {
    fetchGimcana.mockResolvedValue({ estat: 'no_hi_es' })
    munta()
    await screen.findByText('junta.gimcana.needsProva')
    expect(desa()).toBeDisabled()

    escriuProva('Una font')
    expect(desa()).toBeEnabled()
    expect(screen.queryByText('junta.gimcana.needsProva')).toBeNull()
  })

  it('en desar-la torna a la portada, que ho dirà', async () => {
    fetchGimcana.mockResolvedValue({ estat: 'no_hi_es' })
    munta()
    await screen.findByText('junta.gimcana.needsProva')
    escriuProva('Una font')
    fireEvent.click(desa())

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/junta', { replace: true }))
    expect(queHaPassat()?.text).toBe('junta.dit.gimcanaDesada')
  })

  it('amb els equips de la junta es queda i surten els camps dels noms', async () => {
    fetchGimcana
      .mockResolvedValueOnce({ estat: 'no_hi_es' })
      .mockResolvedValue({ ...oberta, mena_equips: 'junta' })
    munta()
    await screen.findByText('junta.gimcana.needsProva')
    fireEvent.click(screen.getByRole('button', { name: /junta.gimcana.mena.junta/ }))
    escriuProva('Una font')
    fireEvent.click(desa())

    await screen.findByText('junta.gimcana.nowName')
    expect(await screen.findAllByRole('textbox', { name: 'junta.gimcana.teamLabel' })).toHaveLength(
      2,
    )
    expect(navigate).not.toHaveBeenCalled()
  })
})
