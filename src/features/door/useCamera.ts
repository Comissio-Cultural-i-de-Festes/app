import { type RefObject, useEffect, useRef, useState } from 'react'

import { loadDetector } from './decoder'

/**
 * La càmera posterior, i un QR llegit a partir d'ella.
 *
 * `BarcodeDetector` és natiu a Chrome d'Android i no existeix a cap iPhone, així
 * que el ponyfill s'importa sempre: fa servir la implementació nativa quan n'hi
 * ha una i un descodificador wasm quan no n'hi ha. Importar-lo de manera
 * peresosa evita que un descodificador acabi al paquet que baixa tothom.
 *
 * El bucle va sobre requestAnimationFrame i no sobre un temporitzador. Un
 * temporitzador segueix disparant-se amb el telèfon a la butxaca i la pantalla
 * apagada, i executar el detector és la cosa més cara que fa aquesta app.
 *
 * La referència de l'element s'hi passa des de fora i no es torna enrere, així
 * que el que retorna aquest hook és estat i res més. Un hook que retorna una
 * referència al costat de l'estat fa que cada lectura d'aquell objecte sigui
 * una lectura de referència, segons el que el compilador pot veure.
 */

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
  // Un «failed» transitori —una altra app tenia la càmera, l'iPhone acabat de
  // desbloquejar— deixava la porta morta fins que algú sortia de la pantalla i
  // hi tornava, amb cua al davant. Aquest comptador és l'única dependència que
  // fa tornar a executar l'efecte; canviar-lo és tornar a demanar la càmera.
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
      const tick = () => {
        frame = requestAnimationFrame(tick)
        if (busy || video.readyState < 2) return
        busy = true
        void detector
          .detect(video)
          .then((codes) => {
            const first = codes[0]
            if (!stopped && first !== undefined && first.rawValue !== '') {
              latest.current(first.rawValue)
            }
          })
          .catch(() => undefined)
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
