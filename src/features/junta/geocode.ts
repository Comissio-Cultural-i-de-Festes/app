/**
 * Cerca d'adreces amb Photon (OpenStreetMap), sense clau. Nominatim prohibeix autocompletar i
 * Google només deixa desar coordenades trenta dies. Si cau, es pot posar el punt d'altres maneres.
 */

const ENDPOINT = 'https://photon.komoot.io/api/'

/** Prou lletres perquè la pregunta signifiqui alguna cosa. */
export const MIN_QUERY = 3

export interface Place {
  readonly label: string
  readonly detail: string
  readonly lat: number
  readonly lng: number
}

interface Feature {
  readonly geometry?: { readonly coordinates?: readonly number[] }
  readonly properties?: Record<string, unknown>
}

function text(props: Record<string, unknown>, key: string): string | null {
  const value = props[key]
  return typeof value === 'string' && value !== '' ? value : null
}

/** El nom del local primer, si n'hi ha. */
function describe(props: Record<string, unknown>): { label: string; detail: string } {
  const name = text(props, 'name')
  const street = text(props, 'street')
  const number = text(props, 'housenumber')
  const city = text(props, 'city') ?? text(props, 'town') ?? text(props, 'village')
  const road = street === null ? null : number === null ? street : `${street} ${number}`

  const label = name ?? road ?? city ?? ''
  const detail = [name === null ? null : road, city, text(props, 'state')]
    .filter((p): p is string => p !== null && p !== label)
    .join(' · ')

  return { label, detail }
}

/** No llança mai: si falla, llista buida. */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const q = query.trim()
  if (q.length < MIN_QUERY) return []

  try {
    const url = new URL(ENDPOINT)
    url.searchParams.set('q', q)
    url.searchParams.set('limit', '6')
    // La comi és d'aquí: prioritzar el que és a prop estalvia que «la sala»
    // surti primer a Ohio. No filtra, només ordena.
    url.searchParams.set('lat', '41.5')
    url.searchParams.set('lon', '2.4')

    const response = await fetch(url, signal === undefined ? {} : { signal })
    if (!response.ok) return []

    const body: unknown = await response.json()
    const features = (body as { features?: readonly Feature[] } | null)?.features ?? []

    // Photon repeteix llocs.
    const seen = new Set<string>()

    return features
      .map((f) => {
        const coords = f.geometry?.coordinates
        const lng = coords?.[0]
        const lat = coords?.[1]
        if (typeof lat !== 'number' || typeof lng !== 'number') return null
        const { label, detail } = describe(f.properties ?? {})
        if (label === '') return null
        return { label, detail, lat, lng }
      })
      .filter((p): p is Place => p !== null)
      .filter((p) => {
        const key = `${p.label}|${p.detail}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
  } catch {
    // Inclou l'AbortError de cada tecla: una cerca cancel·lada no és un error.
    return []
  }
}
