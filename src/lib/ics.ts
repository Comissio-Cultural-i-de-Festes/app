import { brand } from '@/config/brand'
import { safeFilename } from '@/lib/share'

/**
 * Un fitxer `.ics`, que obren els calendaris d'iOS, Android i Outlook. El mateix `UID` fa que
 * tornar-lo a afegir actualitzi l'entrada. Les hores van en UTC i els salts de línia han de ser
 * CRLF, o iOS l'obre buit (RFC 5545).
 */

/** Sense hora de final, quant dura. */
export const DEFAULT_DURATION_MS = 6 * 60 * 60 * 1000

export interface CalendarEvent {
  readonly id: string
  readonly titol: string
  readonly startsAt: string
  readonly endsAt: string | null
  readonly ubicacio: string | null
  readonly descripcio: string | null
}

/** `20261114T210000Z` */
function stamp(date: Date): string {
  return `${date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')}`
}

/** La barra invertida primer, o s'escaparien les que s'afegeixen. */
function escape(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')
}

/** L'RFC demana línies de 75 octets com a màxim; no es pot partir un caràcter. */
function fold(line: string): string {
  const bytes = new TextEncoder().encode(line)
  if (bytes.length <= 75) return line

  const out: string[] = []
  let start = 0
  while (start < bytes.length) {
    // 75 la primera línia, 74 les següents: l'espai de continuació compta.
    let end = Math.min(start + (out.length === 0 ? 75 : 74), bytes.length)
    // Els bytes de continuació d'UTF-8 són `10xxxxxx`.
    while (end > start && end < bytes.length && (bytes[end]! & 0xc0) === 0x80) end--
    out.push(new TextDecoder().decode(bytes.slice(start, end)))
    start = end
  }
  return out.join('\r\n ')
}

function vevent(event: CalendarEvent, origin: string, now: Date): string[] {
  const starts = new Date(event.startsAt)
  const ends =
    event.endsAt === null
      ? new Date(starts.getTime() + DEFAULT_DURATION_MS)
      : new Date(event.endsAt)

  const lines = [
    'BEGIN:VEVENT',
    `UID:${event.id}@comi`,
    `DTSTAMP:${stamp(now)}`,
    // `SEQUENCE` ha de créixer perquè el calendari accepti l'actualització.
    `SEQUENCE:${String(Math.floor(now.getTime() / 60_000))}`,
    `DTSTART:${stamp(starts)}`,
    `DTEND:${stamp(ends)}`,
    `SUMMARY:${escape(event.titol)}`,
    `URL:${origin}/esdeveniment/${event.id}`,
  ]

  if (event.ubicacio !== null && event.ubicacio.trim() !== '') {
    lines.push(`LOCATION:${escape(event.ubicacio)}`)
  }
  // Molts calendaris no ensenyen el camp URL: l'enllaç va també a la descripció.
  const description = [event.descripcio, `${origin}/esdeveniment/${event.id}`]
    .filter((part): part is string => part !== null && part.trim() !== '')
    .join('\n')
  lines.push(`DESCRIPTION:${escape(description)}`)

  lines.push('END:VEVENT')
  return lines
}

export function buildIcs(
  events: readonly CalendarEvent[],
  origin: string,
  now: Date = new Date(),
): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${escape(brand.shortName)}//app//CA`,
    'CALSCALE:GREGORIAN',
    // `PUBLISH`: no és una invitació, així Outlook no hi posa botons de resposta.
    'METHOD:PUBLISH',
    ...events.flatMap((event) => vevent(event, origin, now)),
    'END:VCALENDAR',
  ]

  return `${lines.map(fold).join('\r\n')}\r\n`
}

/** Un nom que algú veurà a la carpeta de descàrregues. */
export function icsFilename(titol: string): string {
  return safeFilename([titol], 'esdeveniment', 'ics')
}
