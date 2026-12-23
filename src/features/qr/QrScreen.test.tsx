import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import * as storedSession from '@/features/session/storedSession'

import { QrScreen } from './QrScreen'
import { qrQuery, readCachedToken } from './api'

/** Un QR disponible a la pantalla i una còpia desada són dues coses diferents. */

const ME = '00000000-0000-4000-8000-000000000001'
const OTHER = '00000000-0000-4000-8000-000000000002'
const TOKEN = 'fd6b16d0-1030-4b84-a8d9-3db4b9fa6205'
const OLD_TOKEN = '97c9b9fb-8900-4476-9446-4ae963a1dad6'

const PROFILE = { data: { estat: 'actiu', nombre: 'Zelaf Luxim' }, isLoading: false }
let profile: { data: typeof PROFILE.data | undefined; isLoading: boolean } = PROFILE

const rpc = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase', () => ({ rpc }))
vi.mock('@/features/session/InviteCodeSheet', () => ({ InviteCodeSheet: () => null }))
vi.mock('@/features/session/useMyProfile', () => ({
  useMyProfile: () => profile,
}))
vi.mock('@/features/session/useUserId', () => ({ useUserId: () => ME }))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
vi.mock('qrcode', () => ({ default: { toCanvas: () => Promise.resolve() } }))

function openQr(client = new QueryClient()) {
  return render(
    <QueryClientProvider client={client}>
      <QrScreen />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  localStorage.clear()
  profile = PROFILE
  onlineManager.setOnline(true)
  rpc.mockReset().mockResolvedValue({ data: TOKEN, error: null })
})

afterEach(() => {
  vi.restoreAllMocks()
  onlineManager.setOnline(true)
})

it('mentre el nom no arriba se li guarda el lloc, i sense xarxa no', () => {
  localStorage.setItem(`comi.qr.${ME}`, TOKEN)
  const before = () => screen.getByRole('img', { name: 'qr.codeLabel' }).parentElement
  profile = { data: undefined, isLoading: true }
  const loading = openQr()
  expect(before()?.previousElementSibling).toHaveAttribute('aria-hidden', 'true')
  loading.unmount()

  profile = { data: undefined, isLoading: false }
  openQr()
  expect(before()?.previousElementSibling?.tagName).toBe('H1')
})

describe('la còpia del passi', () => {
  it('es pot llegir sense xarxa després de tornar a obrir el QR', async () => {
    const first = openQr()
    expect(await screen.findByText('qr.offlineOk')).toBeVisible()
    expect(readCachedToken(ME)).toBe(TOKEN)
    first.unmount()

    onlineManager.setOnline(false)
    openQr()

    expect(screen.getByRole('img', { name: 'qr.codeLabel' })).toBeVisible()
    expect(screen.getByText('qr.offlineOk')).toBeVisible()
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it("mostra el codi disponible si falla l'escriptura i conserva les còpies anteriors", async () => {
    localStorage.setItem(`comi.qr.${ME}`, OLD_TOKEN)
    localStorage.setItem(`comi.qr.${OTHER}`, TOKEN)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('disc ple')
    })
    const client = new QueryClient()
    await client.fetchQuery(qrQuery(ME))
    openQr(client)

    expect(screen.getByRole('img', { name: 'qr.codeLabel' })).toBeVisible()
    expect(screen.getByText('qr.offlineUnavailable')).toBeVisible()
    expect(screen.getByText('qr.fallback')).toBeVisible()
    expect(screen.queryByText('qr.offlineOk')).toBeNull()
    expect(readCachedToken(ME)).toBe(OLD_TOKEN)
    expect(readCachedToken(OTHER)).toBe(TOKEN)
  })

  it('comprova que pot rellegir el codi encara que escriure no doni error', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => undefined)
    openQr()

    expect(await screen.findByText('qr.offlineUnavailable')).toBeVisible()
    expect(screen.getByRole('img', { name: 'qr.codeLabel' })).toBeVisible()
    expect(screen.queryByText('qr.offlineOk')).toBeNull()
  })
})

it('sense xarxa i sense perfil, el nom surt de la sessió desada', () => {
  localStorage.setItem(`comi.qr.${ME}`, TOKEN)
  vi.spyOn(storedSession, 'storedUser').mockReturnValue({ id: ME, name: 'Zelaf Luxim' })
  profile = { data: undefined, isLoading: false }
  onlineManager.setOnline(false)
  openQr()
  expect(screen.getAllByText('Zelaf Luxim').length).toBeGreaterThan(0)
})
