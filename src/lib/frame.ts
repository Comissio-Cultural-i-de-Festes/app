/**
 * Un fotograma d'una càmera en marxa.
 *
 * Totes dues fotografies de l'app es fan a partir d'un `<video>` que ja està
 * emetent: la càmera posterior de l'escàner, i la frontal a la pantalla de
 * sortida. Així que no hi ha un segon `getUserMedia`, ni un segon permís, ni
 * cap flaix negre: la imatge és un fotograma que s'hauria dibuixat de totes
 * maneres, copiat a un canvas.
 *
 * Més petit que una portada a propòsit. `door-photos` té un sostre de dos
 * megabytes contra els cinc de `event-covers`, i una cara a la porta mai no es
 * mira més gran que una pantalla de telèfon, així que 1080 al costat llarg ja
 * és més del que ningú veu. Un cartell és el que s'amplia; això no.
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
