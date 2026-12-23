import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { takeReturn } from './returnTo'
import { clearOAuthMark, looksStranded, signInWithGoogle } from './useGoogleSignIn'

let mockStandalone = false
const signInWithOAuth = vi.fn()

vi.mock('@/lib/platform', () => ({
  isIos: () => true,
  isStandalone: () => mockStandalone,
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithOAuth: (...args: unknown[]) => signInWithOAuth(...args) as unknown,
    },
  },
}))

const NOW = new Date('2026-09-01T20:00:00Z').getTime()

beforeEach(() => {
  mockStandalone = false
  localStorage.clear()
  signInWithOAuth.mockReset()
  signInWithOAuth.mockResolvedValue({ error: null })
})

afterEach(() => {
  clearOAuthMark()
})

describe('signing in with Google', () => {
  it('redirects in the same tab, never a popup', async () => {
    // Una finestra emergent no s'obre mai en una app iOS instal·lada, i supabase-js
    // fa un window.location.assign tret que se li digui el contrari. Demanar
    // skipBrowserRedirect o una finestra emergent trencaria l'únic context per al
    // qual està pensat tot aquest disseny.
    await signInWithGoogle(null)

    const options = signInWithOAuth.mock.calls[0]?.[0] as { options?: Record<string, unknown> }
    expect(options.options).not.toHaveProperty('skipBrowserRedirect')
  })

  it('carries the invitation code through the round trip', async () => {
    // Google diu qui ets. El codi és el que et deixa entrar, i ha de sobreviure
    // a un viatge per dos altres orígens per poder-se canviar a la tornada,
    // també quan l'enllaç s'ha obert en un altre dispositiu.
    await signInWithGoogle('ALFA-7F3K')

    const call = signInWithOAuth.mock.calls[0]?.[0] as {
      provider: string
      options: { redirectTo: string }
    }
    expect(call.provider).toBe('google')
    const redirect = new URL(call.options.redirectTo)
    expect(redirect.origin).toBe(window.location.origin)
    expect(redirect.searchParams.get('codi')).toBe('ALFA-7F3K')
  })

  it('sends nothing extra when there is no code', async () => {
    await signInWithGoogle(null)
    const call = signInWithOAuth.mock.calls[0]?.[0] as { options: { redirectTo: string } }
    expect(new URL(call.options.redirectTo).searchParams.has('codi')).toBe(false)
  })

  it('redirects back inside the manifest scope, which is what returns to the app', async () => {
    // L'àmbit del manifest és "/", així que qualsevol URL del nostre origen és
    // dins. Un aterratge fora d'àmbit deixaria la persona al navegador de l'app
    // amb la sessió al magatzem equivocat.
    await signInWithGoogle(null)
    const call = signInWithOAuth.mock.calls[0]?.[0] as { options: { redirectTo: string } }
    expect(new URL(call.options.redirectTo).pathname).toBe('/')
  })
})

describe('la fitxa on volia anar', () => {
  it('es desa abans de marxar a Google', async () => {
    window.history.replaceState(null, '', '/esdeveniment/abc?codi=XYZ')
    await signInWithGoogle('XYZ')
    expect(takeReturn()).toBe('/esdeveniment/abc')
    window.history.replaceState(null, '', '/')
  })

  it("no desa res d'una ruta que no és una fitxa", async () => {
    window.history.replaceState(null, '', '/junta/socis')
    await signInWithGoogle(null)
    expect(takeReturn()).toBeNull()
    window.history.replaceState(null, '', '/')
  })
})

describe('spotting a round trip that did not come back', () => {
  it('says nothing in a browser tab, where giving up looks identical', async () => {
    mockStandalone = false
    await signInWithGoogle(null)
    expect(looksStranded(NOW + 1000)).toBe(false)
  })

  it('flags it in an installed app that came back with no session', async () => {
    mockStandalone = true
    vi.setSystemTime(NOW)
    await signInWithGoogle(null)

    expect(looksStranded(NOW + 1000)).toBe(true)
    vi.useRealTimers()
  })

  it('says nothing if no round trip was ever started', () => {
    mockStandalone = true
    expect(looksStranded(NOW)).toBe(false)
  })

  it('stops flagging long after the fact', async () => {
    // Qui va entrar fa quinze dies i avui està desconnectat no ha quedat penjat,
    // només està desconnectat.
    mockStandalone = true
    vi.setSystemTime(NOW)
    await signInWithGoogle(null)

    expect(looksStranded(NOW + 20 * 60 * 1000)).toBe(false)
    vi.useRealTimers()
  })

  it('is cleared once a session lands', async () => {
    mockStandalone = true
    vi.setSystemTime(NOW)
    await signInWithGoogle(null)
    clearOAuthMark()

    expect(looksStranded(NOW + 1000)).toBe(false)
    vi.useRealTimers()
  })

  it('does not leave the mark behind when the call itself failed', async () => {
    // Res no ha sortit del dispositiu, així que res no ha pogut quedar penjat.
    mockStandalone = true
    signInWithOAuth.mockResolvedValue({ error: { message: 'provider is not enabled' } })

    const { error } = await signInWithGoogle(null)

    expect(error).not.toBeNull()
    expect(looksStranded(NOW)).toBe(false)
  })
})
