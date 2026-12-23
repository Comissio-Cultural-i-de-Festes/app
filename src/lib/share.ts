/**
 * Web Share quan accepta fitxers (`canShare` amb un File de debò); si no, descàrrega i
 * el botó ho diu.
 */

export type ShareOutcome = 'shared' | 'saved' | 'cancelled' | 'failed'

function fileOf(blob: Blob, filename: string): File {
  return new File([blob], filename, { type: blob.type })
}

export function canShareFiles(blob: Blob, filename: string): boolean {
  try {
    return (
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [fileOf(blob, filename)] })
    )
  } catch {
    // Alguns motors llancen un error en lloc de retornar false per un contingut no admès.
    return false
  }
}

export async function shareCard(
  blob: Blob,
  filename: string,
  text?: string,
): Promise<ShareOutcome> {
  const file = fileOf(blob, filename)

  if (canShareFiles(blob, filename)) {
    try {
      await navigator.share({ files: [file], ...(text === undefined ? {} : { text }) })
      return 'shared'
    } catch (cause) {
      // Tancar el full és un AbortError, i no és un fracàs: la persona ha decidit no
      // fer-ho. Dir-li que alguna cosa ha anat malament quan ha premut cancel·lar
      // és l'app discutint amb ella.
      if (cause instanceof DOMException && cause.name === 'AbortError') return 'cancelled'
      return 'failed'
    }
  }

  return download(blob, filename)
}

/**
 * L'URL es revoca més tard perquè WebKit no cancel·li. Exportada per al fitxer de
 * viatgers, que no ha d'anar al full de compartir.
 */
export function download(blob: Blob, filename: string): ShareOutcome {
  try {
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    anchor.rel = 'noopener'
    anchor.style.display = 'none'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    setTimeout(() => {
      URL.revokeObjectURL(url)
    }, 10_000)
    return 'saved'
  } catch {
    return 'failed'
  }
}

/**
 * Un nom de fitxer que algú veurà al seu rodet de fotos.
 *
 * Només els caràcters dels quals un sistema de fitxers n'està segur, i mai
 * buit: un enllaç amb `download=""` desa el fitxer amb el nom de l'origen.
 */
export function cardFilename(parts: readonly string[]): string {
  return safeFilename(parts, 'targeta', 'png')
}

/** La mateixa regla, per a un fitxer que no és una targeta. */
export function safeFilename(parts: readonly string[], fallback: string, ext: string): string {
  const slug = parts
    .join('-')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `${slug === '' ? fallback : slug}.${ext}`
}
