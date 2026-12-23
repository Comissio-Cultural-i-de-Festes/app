/**
 * Surt quan l'esdeveniment ha acabat i durant 36 hores, per no fer aritmètica de dies
 * amb zona horària.
 */

const KEY = 'comi.exitPhoto.dismissed'

const HOUR_MS = 3_600_000
export const CARD_WINDOW_MS = 36 * HOUR_MS

function readDismissed(): readonly string[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw === null) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    // Mode privat, emmagatzematge bloquejat, o dades d'un altre sota la nostra clau.
    // En cas d'error es mostra la targeta, que és la direcció inofensiva.
    return []
  }
}

/**
 * «Ara no», recordat per esdeveniment: descartar-ne un no ha de descartar
 * el següent.
 */
export function dismissExitCard(eventId: string): void {
  try {
    const kept = [...new Set([...readDismissed(), eventId])].slice(-20)
    localStorage.setItem(KEY, JSON.stringify(kept))
  } catch {
    // Res a fer. La targeta torna, i la finestra es tanca igualment.
  }
}

export function wasDismissed(eventId: string): boolean {
  return readDismissed().includes(eventId)
}

/**
 * Si la targeta d'aquesta nit ha de sortir a la pantalla d'inici.
 *
 * `endedAt` és el final del propi esdeveniment, no el moment en què va
 * començar: una targeta que diu «ahir a la nit» mentre la festa encara
 * continua és una mentida dita a algú que hi és en aquell moment.
 */
export function shouldOfferExitPhoto(
  endedAt: Date,
  hasExitPhoto: boolean,
  eventId: string,
  now = Date.now(),
): boolean {
  if (hasExitPhoto) return false
  if (wasDismissed(eventId)) return false
  const ended = endedAt.getTime()
  return now >= ended && now < ended + CARD_WINDOW_MS
}
