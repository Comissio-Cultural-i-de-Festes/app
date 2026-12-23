import { type RefObject, useEffect, useState } from 'react'

import type { CameraError } from '@/features/door/useCamera'

/**
 * No fa servir `useCamera`, que porta el detector de QR. El fotograma es llegeix amb
 * `captureFrame`.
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
