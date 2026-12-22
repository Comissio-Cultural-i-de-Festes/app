import { type RefObject, useEffect, useState } from 'react'

import type { CameraError } from '@/features/door/useCamera'

/**
 * La càmera, apuntant cap a tu.
 *
 * No `useCamera`: aquest existeix per executar un detector de QR a cada
 * fotograma, que és el més car de tota l'app i exactament el que aquesta
 * pantalla no ha de fer. El que queda un cop tret el detector és prou curt
 * per llegir-lo d'una tirada, i tenir-ho separat vol dir que el bucle de la
 * porta no es pot trencar des d'aquí.
 *
 * Tampoc no es torna el flux: el fotograma es llegeix de l'element `<video>`
 * amb `captureFrame`, així que a qui ho crida no li queda res a fer amb un
 * `MediaStream` més que oblidar d'aturar-lo.
 */
export function useSelfie(
  videoRef: RefObject<HTMLVideoElement | null>,
  facing: 'user' | 'environment',
): CameraError | null {
  const [error, setError] = useState<CameraError | null>(null)

  useEffect(() => {
    let stream: MediaStream | null = null
    let stopped = false

    async function start() {
      const video = videoRef.current
      if (video === null) return

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          // `ideal` i no `exact`: un portàtil només té una càmera, i negar-se a
          // obrir-la perquè no és la frontal seria absurd.
          video: { facingMode: { ideal: facing } },
          audio: false,
        })
      } catch (cause) {
        if (stopped) return
        const name = cause instanceof DOMException ? cause.name : ''
        setError(
          name === 'NotAllowedError' ? 'denied' : name === 'NotFoundError' ? 'missing' : 'failed',
        )
        return
      }
      if (stopped) {
        for (const track of stream.getTracks()) track.stop()
        return
      }

      setError(null)
      video.srcObject = stream
      await video.play().catch(() => undefined)
    }

    void start()

    return () => {
      stopped = true
      if (stream !== null) for (const track of stream.getTracks()) track.stop()
    }
  }, [videoRef, facing])

  return error
}
