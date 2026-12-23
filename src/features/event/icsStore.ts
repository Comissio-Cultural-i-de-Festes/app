import { type CalendarEvent, buildIcs, icsFilename } from '@/lib/ics'

/**
 * El navegador no sap si el fitxer és al calendari: només es guarda que s'ha baixat
 * (`localStorage`, per mòbil). Per això «Torna-hi», que no duplica (mateix UID).
 */

const ADDED_KEY = 'comi.calendar.added'

function read(key: string): readonly string[] {
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : []
  } catch {
    // Safari en privat llança en llegir, i un JSON que algú hagi tocat a mà
    // no ha de deixar la pantalla sense pintar.
    return []
  }
}

function add(key: string, eventId: string): void {
  try {
    const next = [...new Set([...read(key), eventId])].slice(-200)
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    /* Una comoditat. Si no es pot desar, el botó encara funciona. */
  }
}

/** Si des d'aquest navegador ja s'ha baixat el fitxer d'aquest esdeveniment. */
export function wasAdded(eventId: string): boolean {
  return read(ADDED_KEY).includes(eventId)
}

export function markAdded(eventId: string): void {
  add(ADDED_KEY, eventId)
}

/**
 * `download` i no `navigator.share`, que obriria WhatsApp i no el calendari. L'URL es
 * revoca més tard perquè WebKit no cancel·li.
 */
export function downloadIcs(events: readonly CalendarEvent[], filename?: string): boolean {
  if (events.length === 0) return false

  try {
    const ics = buildIcs(events, window.location.origin)
    // El BOM no hi va: l'RFC vol UTF-8 sense marca, i el calendari d'Android
    // ensenya el BOM com a part del primer camp.
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)

    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename ?? icsFilename(events[0]?.titol ?? '')
    anchor.rel = 'noopener'
    anchor.style.display = 'none'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    setTimeout(() => {
      URL.revokeObjectURL(url)
    }, 10_000)

    return true
  } catch {
    return false
  }
}
