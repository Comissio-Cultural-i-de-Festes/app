import { type RefObject, useEffect, useRef, useState } from 'react'

import { forgetDecoder, loadDetector } from './decoder'

/**
 * `barcode-detector` fa de ponyfill (iOS no té `BarcodeDetector`). rAF i no un
 * temporitzador, que seguiria amb la pantalla apagada. La ref ve de fora per al
 * compilador.
 */

/** Deu lectures per segon: amb una per fotograma, un mòbil mitjà no fa res més. */
const READ_EVERY_MS = 100

/** Un segon sencer sense poder llegir no és un fotograma dolent: falta el lector. */
const FAILS_IN_A_ROW = 10

export type CameraError = 'denied' | 'missing' | 'failed'

export interface Camera {
  readonly error: CameraError | null
  /** Torna a demanar el corrent. Res més del hook es reinicia. */
  readonly retry: () => void
}

export function useCamera(
  videoRef: RefObject<HTMLVideoElement | null>,
  onCode: (value: string) => void,
): Camera {
  const [error, setError] = useState<CameraError | null>(null)
  // Comptador per tornar a demanar la càmera sense sortir de la pantalla després d'un
  // error passatger.
  const [attempt, setAttempt] = useState(0)

  // La funció de callback canvia a cada render de la pantalla de dalt. Es guarda
  // en una ref perquè la càmera no es desmunti i es torni a engegar cada cop,
  // que en un telèfon és un flaix negre visible i mig segon sense escanejar.
  const latest = useRef(onCode)
  useEffect(() => {
    latest.current = onCode
  }, [onCode])

  useEffect(() => {
    let stream: MediaStream | null = null
    let frame = 0
    let stopped = false
    let starting = true
    let denied = false

    // El sistema pot prendre la càmera (una trucada, el mòbil bloquejat) i la
    // imatge es queda negra. Amagada no es torna a demanar: ho fa el retorn.
    const restart = () => {
      if (!stopped && document.visibilityState === 'visible') setAttempt((n) => n + 1)
    }
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || starting || denied) return
      if (stream === null || stream.getTracks().some((track) => track.readyState === 'ended')) {
        restart()
      } else {
        void videoRef.current?.play().catch(() => undefined)
      }
    }
    document.addEventListener('visibilitychange', onVisible)

    async function start() {
      const video = videoRef.current
      if (video === null) return

      // Un reintent comença sense error: si el segon intent també falla,
      // `setError` el torna a posar, i si va bé la pantalla ha de deixar de
      // parlar del primer.
      setError(null)

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
      } catch (cause) {
        if (stopped) return
        const name = cause instanceof DOMException ? cause.name : ''
        denied = name === 'NotAllowedError'
        starting = false
        setError(
          name === 'NotAllowedError' ? 'denied' : name === 'NotFoundError' ? 'missing' : 'failed',
        )
        return
      }
      if (stopped) {
        for (const track of stream.getTracks()) track.stop()
        return
      }

      for (const track of stream.getTracks()) track.addEventListener('ended', restart)
      video.srcObject = stream
      await video.play().catch(() => undefined)

      let detector: InstanceType<Awaited<ReturnType<typeof loadDetector>>>
      try {
        const BarcodeDetector = await loadDetector()
        if (stopped) return
        detector = new BarcodeDetector({ formats: ['qr_code'] })
      } catch {
        if (stopped) return
        for (const track of stream.getTracks()) track.stop()
        setError('failed')
        return
      }

      starting = false
      let busy = false
      let last = -READ_EVERY_MS
      let fails = 0
      const tick = (now: number) => {
        frame = requestAnimationFrame(tick)
        if (busy || video.readyState < 2 || now - last < READ_EVERY_MS) return
        busy = true
        last = now
        void detector
          .detect(video)
          .then((codes) => {
            fails = 0
            const first = codes[0]
            if (!stopped && first !== undefined && first.rawValue !== '') {
              latest.current(first.rawValue)
            }
          })
          .catch(() => {
            fails += 1
            if (stopped || fails < FAILS_IN_A_ROW) return
            // Sense xarxa i sense el lector desat, la càmera es veuria bé i no
            // llegiria res. S'oblida perquè el reintent el torni a baixar.
            cancelAnimationFrame(frame)
            for (const track of stream?.getTracks() ?? []) track.stop()
            forgetDecoder()
            setError('failed')
          })
          .finally(() => {
            busy = false
          })
      }
      frame = requestAnimationFrame(tick)
    }

    void start()

    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', onVisible)
      cancelAnimationFrame(frame)
      if (stream !== null) for (const track of stream.getTracks()) track.stop()
    }
  }, [videoRef, attempt])

  return {
    error,
    retry: () => {
      setAttempt((n) => n + 1)
    },
  }
}
