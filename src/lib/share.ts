/**
 * Treure una targeta del mòbil.
 *
 * Dos camins, i quin té un mòbil no és una cosa per endevinar. La Web Share de
 * nivell 2 —`navigator.share({ files })`— obre el full del sistema, que és
 * l'única manera d'arribar a Instagram o TikTok des d'un navegador. Quan no
 * existeix, el fitxer passa a la maquinària de descàrrega i el botó canvia el
 * que diu en lloc de desaparèixer: «el botó no desapareix mai, canvia de feina».
 *
 * `canShare({ files })` i no `typeof navigator.share`. Un Chrome d'escriptori té
 * `share` i rebutja fitxers; el Safari d'iOS en una finestra privada el té i ho
 * rebutja tot. Preguntar pel contingut real és l'única pregunta amb una resposta
 * útil, i s'ha de fer amb un File de veritat —un objecte pla rep un fals negatiu.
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
 * El pla B: a les descàrregues, i la persona ho publica ella mateixa.
 *
 * La URL d'objecte es revoca al següent fotograma en lloc de fer-ho de seguida
 * —revocar-la dins de la mateixa tasca cancel·la la descàrrega a WebKit— i
 * l'ancora no es deixa mai al document.
 *
 * Exportada perquè el fitxer de dades de viatger de la junta hi va directe,
 * sense passar pel full de compartir: són dades personals, i el camí per
 * defecte no ha de ser oferir-les a totes les apps del mòbil.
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
