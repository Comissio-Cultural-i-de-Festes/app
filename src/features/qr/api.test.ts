import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()

vi.mock('@/lib/supabase', () => ({
  rpc: (...args: unknown[]) => rpc(...args) as unknown,
}))

const { fetchQrToken, forgetCachedTokens, readCachedToken } = await import('./api')

const ME = '00000000-0000-4000-8000-000000000001'
const OTHER = '00000000-0000-4000-8000-000000000002'
const TOKEN = 'fd6b16d0-1030-4b84-a8d9-3db4b9fa6205'

beforeEach(() => {
  localStorage.clear()
  rpc.mockReset()
})

describe('the door pass', () => {
  it('keeps the token so the next time needs no signal', async () => {
    rpc.mockResolvedValue({ data: TOKEN, error: null })

    await fetchQrToken(ME)

    expect(readCachedToken(ME)).toBe(TOKEN)
  })

  it('hands back the kept one when the request fails', async () => {
    // Tota la raó d'existir d'aquesta pantalla sense xarxa. Un soterrani, una
    // masia, cent mòbils en una sola antena: el mòbil del soci no ha de
    // necessitar connexió, només l'escàner.
    rpc.mockResolvedValueOnce({ data: TOKEN, error: null })
    await fetchQrToken(ME)

    rpc.mockResolvedValue({ data: null, error: { message: 'network', code: '' } })

    await expect(fetchQrToken(ME)).resolves.toBe(TOKEN)
  })

  it('fails when there is nothing kept and nothing to be had', async () => {
    // Millor que renderitzar un QR buit, que se llegeix com un desconegut.
    rpc.mockResolvedValue({ data: null, error: { message: 'network', code: '' } })

    await expect(fetchQrToken(ME)).rejects.toBeDefined()
  })

  it('keeps one token per person, because a phone gets passed around', async () => {
    rpc.mockResolvedValueOnce({ data: TOKEN, error: null })
    await fetchQrToken(ME)

    expect(readCachedToken(OTHER)).toBeNull()
  })

  it('forgets every token on the way out', async () => {
    // Tancar sessió és l'únic moment en què un mòbil compartit deixa de ser teu, i
    // un passi de porta que queda enrere és un passi que algú altre pot fer servir.
    rpc.mockResolvedValue({ data: TOKEN, error: null })
    await fetchQrToken(ME)
    await fetchQrToken(OTHER)

    forgetCachedTokens()

    expect(readCachedToken(ME)).toBeNull()
    expect(readCachedToken(OTHER)).toBeNull()
  })

  it('survives storage being unavailable', () => {
    // Mode privat, o un navegador que bloqueja les dades dels llocs. La pantalla
    // ha de funcionar igualment amb connexió.
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })

    expect(readCachedToken(ME)).toBeNull()
    spy.mockRestore()
  })

  it('does not keep a token that lands after sign-out', async () => {
    let answer: (value: { data: string; error: null }) => void = () => undefined
    rpc.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve
      }),
    )

    const pending = fetchQrToken(ME)
    forgetCachedTokens()
    answer({ data: TOKEN, error: null })
    await pending

    expect(readCachedToken(ME)).toBeNull()
  })
})
