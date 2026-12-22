import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useCamera } from './useCamera'
import { useWakeLock } from './useWakeLock'

vi.mock('./decoder', () => ({
  loadDetector: () =>
    Promise.resolve(
      class {
        detect = () => Promise.resolve([])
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
