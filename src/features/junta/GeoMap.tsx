import 'leaflet/dist/leaflet.css'

import * as L from 'leaflet'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * El punt es comprova i s'ajusta arrossegant. Rajoles d'OSM dessaturades (CARTO demana
 * clau) i marcador `divIcon`, perquè el PNG de Leaflet no surt al build.
 */

export interface Point {
  readonly lat: number
  readonly lng: number
}

/**
 * De nit les rajoles, que només n'hi ha de clares, es giren. Els botons i l'atribució,
 * amb `!` perquè els estils de Leaflet van fora de les capes.
 */
const COLORS =
  '[&_.leaflet-tile-pane]:[filter:saturate(0.35)] ' +
  '[:root[data-tema=nit]_&_.leaflet-tile-pane]:[filter:invert(1)_hue-rotate(180deg)_saturate(0.35)_brightness(0.9)] ' +
  '[&_.leaflet-bar_a]:bg-app! [&_.leaflet-bar_a]:text-fg! [&_.leaflet-bar_a]:border-surface-7! ' +
  '[&_.leaflet-control-attribution]:bg-app! [&_.leaflet-control-attribution]:text-fg! ' +
  '[&_.leaflet-control-attribution_a]:text-fg!'

/** Ancorat al centre: el pin és un cercle sense punta. */
const PIN = L.divIcon({
  className: '',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
  html:
    '<span style="display:block;width:22px;height:22px;border-radius:50%;' +
    'background:#db0815;border:3px solid #fff;' +
    'box-shadow:0 2px 8px rgba(0,0,0,0.6)"></span>',
})

export function GeoMap({
  point,
  radius,
  onPick,
}: {
  readonly point: Point | null
  readonly radius: number
  readonly onPick: (p: Point) => void
}) {
  const { t } = useTranslation()
  const host = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const marker = useRef<L.Marker | null>(null)
  const ring = useRef<L.Circle | null>(null)
  // La crida viu en una ref perquè el mapa es crea un sol cop: posar-la a les
  // dependències de l'efecte el reconstruiria a cada tecla del formulari.
  const pick = useRef(onPick)
  useEffect(() => {
    pick.current = onPick
  }, [onPick])

  // Punt inicial en una ref: a les dependències refaria el mapa i es perdria el zoom.
  const first = useRef(point)

  useEffect(() => {
    const el = host.current
    if (el === null || map.current !== null) return

    // Sense punt encara: el mapa s'obre on sigui i el primer toc el posa.
    const start = first.current ?? { lat: 41.5, lng: 2.4 }
    const instance = L.map(el, { attributionControl: true }).setView(
      [start.lat, start.lng],
      first.current === null ? 11 : 16,
    )

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      // El màxim que serveixen els servidors d'OSM; més amunt, rajoles buides.
      maxZoom: 19,
      // L'atribució amb enllaç no és decoració: és la condició d'ús d'OSM.
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(instance)

    instance.on('click', (event: L.LeafletMouseEvent) => {
      pick.current({ lat: event.latlng.lat, lng: event.latlng.lng })
    })

    map.current = instance

    // Si Leaflet es crea amb el contenidor a zero, el mapa surt buit: cal observar-ne
    // la mida.
    const watcher = new ResizeObserver(() => {
      instance.invalidateSize()
    })
    watcher.observe(el)

    return () => {
      watcher.disconnect()
      instance.remove()
      map.current = null
      marker.current = null
      ring.current = null
    }
  }, [])

  // El marcador i el cercle segueixen el punt i el radi sense refer el mapa.
  useEffect(() => {
    const instance = map.current
    if (instance === null) return

    if (point === null) {
      marker.current?.remove()
      ring.current?.remove()
      marker.current = null
      ring.current = null
      return
    }

    const at = L.latLng(point.lat, point.lng)
    if (marker.current === null) {
      marker.current = L.marker(at, { draggable: true, icon: PIN }).addTo(instance)
      marker.current.on('dragend', () => {
        const moved = marker.current?.getLatLng()
        if (moved !== undefined) pick.current({ lat: moved.lat, lng: moved.lng })
      })
    } else {
      marker.current.setLatLng(at)
    }

    if (ring.current === null) {
      ring.current = L.circle(at, {
        radius,
        color: '#db0815',
        weight: 2,
        fillOpacity: 0.12,
      }).addTo(instance)
    } else {
      ring.current.setLatLng(at)
      ring.current.setRadius(radius)
    }

    // Només es recentra si el punt surt de la vista, perquè arrossegant el mapa no
    // llisqui sota el dit.
    if (!instance.getBounds().contains(at)) instance.setView(at, 16)
  }, [point, radius])

  return (
    <div
      ref={host}
      role="application"
      aria-label={t('junta.geo.mapLabel')}
      className={`mt-6 h-[220px] w-full border border-surface-8 bg-surface-2 ${COLORS}`}
    />
  )
}

export default GeoMap
