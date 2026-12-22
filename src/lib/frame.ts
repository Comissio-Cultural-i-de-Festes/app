/**
 * El fotograma surt del `<video>` en marxa i es redueix a 1080 px: `door-photos` té un
 * límit de 2 MB.
 */

const MAX_EDGE = 1080
const JPEG_QUALITY = 0.8

export async function captureFrame(video: HTMLVideoElement | null): Promise<Blob | null> {
  // `videoWidth` és 0 fins que arriba el primer fotograma. Capturar abans dona un
  // canvas buit, que es pujaria com un rectangle negre.
  if (video === null || video.videoWidth === 0 || video.videoHeight === 0) return null

  const scale = Math.min(1, MAX_EDGE / Math.max(video.videoWidth, video.videoHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(video.videoWidth * scale)
  canvas.height = Math.round(video.videoHeight * scale)

  const context = canvas.getContext('2d')
  if (context === null) return null
  context.drawImage(video, 0, 0, canvas.width, canvas.height)

  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY)
  })
}
