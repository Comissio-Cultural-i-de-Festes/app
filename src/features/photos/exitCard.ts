/**
 * Quan surt la targeta «encara et deus una fotografia» a la pantalla d'inici.
 *
 * Dues regles, ambdues dels dibuixos. Apareix quan l'esdeveniment ha acabat:
 * mai durant, i mai abans. I desapareix per la nit següent. El botó de la pàgina
 * de l'esdeveniment passat és el permanent; això és el recordatori, i un
 * recordatori que es queda per sempre no és un recordatori.
 *
 * La finestra són 36 hores des del final de l'esdeveniment, no «el final del
 * dia de calendari següent a la zona horària de l'associació», que és el que
 * promet el text literalment. La diferència són unes quantes hores a la vora
 * d'una targeta que ningú no cronometra, i la versió honesta necessitaria
 * aritmètica de dates amb zona horària, per a la qual aquesta app no té cap
 * llibreria. Escrit i no amagat: una festa que acaba a les quatre del dissabte
 * al matí té la seva targeta fins a la tarda de diumenge, i «es tanca aquesta
 * nit» és cert quan es llegeix el dissabte.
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
