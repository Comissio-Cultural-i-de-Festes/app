import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useCamera } from './useCamera'
import { useWakeLock } from './useWakeLock'

const detect = vi.hoisted(() => vi.fn<() => Promise<never[]>>())
const forgetDecoder = vi.hoisted(() => vi.fn())
vi.mock('./decoder', () => ({
  forgetDecoder,
  loadDetector: () =>
    Promise.resolve(
      class {
        detect = detect
      },
    ),
}))

class Track extends EventTarget {
  readyState: 'live' | 'ended' = 'live'
  stop = () => {
    this.readyState = 'ended'
  }
}

let tracks: Track[] = []
const getUserMedia = vi.fn(() => {
  const track = new Track()
  tracks.push(track)
  return Promise.resolve({ getTracks: () => [track] })
})

function visibility(state: 'visible' | 'hidden') {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
  document.dispatchEvent(new Event('visibilitychange'))
}

function open() {
  const video = document.createElement('video')
  video.play = () => Promise.resolve()
  const ref = { current: video }
  return renderHook(() => useCamera(ref, () => undefined))
}

beforeEach(() => {
  tracks = []
  getUserMedia.mockClear()
  forgetDecoder.mockClear()
  detect.mockReset().mockResolvedValue([])
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia },
    configurable: true,
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('la càmera de la porta', () => {
  it('es torna a demanar quan el sistema l’atura', async () => {
    open()
    await waitFor(() => {
      expect(getUserMedia).toHaveBeenCalledTimes(1)
    })
    await Promise.resolve()

    tracks[0]!.readyState = 'ended'
    tracks[0]!.dispatchEvent(new Event('ended'))

    await waitFor(() => {
      expect(getUserMedia).toHaveBeenCalledTimes(2)
    })
  })

  it('si s’atura amagada, es reprèn en tornar; si segueix viva, no es toca', async () => {
    open()
    await waitFor(() => {
      expect(getUserMedia).toHaveBeenCalledTimes(1)
    })
    await new Promise((resolve) => setTimeout(resolve, 0))

    visibility('hidden')
    visibility('visible')
    expect(getUserMedia).toHaveBeenCalledTimes(1)

    visibility('hidden')
    tracks[0]!.readyState = 'ended'
    tracks[0]!.dispatchEvent(new Event('ended'))
    expect(getUserMedia).toHaveBeenCalledTimes(1)
    visibility('visible')

    await waitFor(() => {
      expect(getUserMedia).toHaveBeenCalledTimes(2)
    })
  })
})

describe('la lectura', () => {
  /** Fa córrer la pantalla a 60 fotogrames per segon, amb la càmera a punt. */
  async function mira(ms: number) {
    let next: FrameRequestCallback | null = null
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) => {
      next = frame
      return 1
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
      next = null
    })
    vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockReturnValue(4)
    const view = open()
    await waitFor(() => {
      expect(next).not.toBeNull()
    })
    await act(async () => {
      for (let now = 0; now < ms; now += 1000 / 60) {
        const frame = next
        next = null
        frame?.(now)
        await new Promise((resolve) => setTimeout(resolve, 0))
      }
    })
    return view
  }

  it('mira el codi unes deu vegades per segon, no a cada fotograma', async () => {
    await mira(1000)
    expect(detect.mock.calls.length).toBeGreaterThanOrEqual(8)
    expect(detect.mock.calls.length).toBeLessThanOrEqual(10)
  })

  it('si el lector no hi és ho diu, i el reintent el torna a baixar', async () => {
    detect.mockRejectedValue(new Error('sense xarxa'))
    const view = await mira(3000)
    expect(detect).toHaveBeenCalledTimes(10)
    expect(forgetDecoder).toHaveBeenCalledTimes(1)
    expect(tracks[0]!.readyState).toBe('ended')
    expect(view.result.current.error).toBe('failed')
  })

  it('un fotograma dolent entre lectures bones no és cap error', async () => {
    let n = 0
    detect.mockImplementation(() =>
      n++ % 2 === 0 ? Promise.reject(new Error('fotograma')) : Promise.resolve([]),
    )
    const view = await mira(4000)
    expect(view.result.current.error).toBeNull()
  })
})

describe('la pantalla encesa', () => {
  it('es torna a demanar en tornar i es deixa anar en sortir', async () => {
    const release = vi.fn(() => Promise.resolve())
    const request = vi.fn(() => Promise.resolve({ release }))
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true })

    const view = renderHook(() => {
      useWakeLock()
    })
    visibility('hidden')
    visibility('visible')
    await Promise.resolve()

    expect(request).toHaveBeenCalledTimes(2)
    view.unmount()
    expect(release).toHaveBeenCalled()
    Reflect.deleteProperty(navigator, 'wakeLock')
  })
})
