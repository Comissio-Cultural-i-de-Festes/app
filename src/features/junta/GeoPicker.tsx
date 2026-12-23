import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { getFix } from '@/features/checkin/api'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import type { Point } from './GeoMap'
import { Field, INPUT } from './formBits'
import { MIN_QUERY, type Place, searchPlaces } from './geocode'
import { Button } from '@/ui/Button/Button'

/**
 * S'escriu l'adreça i se'n tria un resultat; també «Soc aquí» o enganxar coordenades,
 * per si el cercador (d'un tercer) no hi és.
 */

const GeoMap = lazy(() => import('./GeoMap'))

export interface Geo {
  readonly lat: number
  readonly lng: number
  readonly radi_m: number
}

const DEFAULT_RADIUS = 150
/**
 * La base admet fins a 2.000 m, però així la franja útil (50-300) no es podria afinar.
 */
const MIN_RADIUS = 20
const MAX_RADIUS = 1000
/** Prou perquè no surti una petició per tecla, prou poc per no notar-ho. */
const DEBOUNCE_MS = 350

export function GeoPicker({
  where,
  onWhere,
  value,
  onChange,
  withPoint = true,
}: {
  /** El text que llegeix la gent: `events.ubicacion`. */
  readonly where: string
  readonly onWhere: (text: string) => void
  readonly value: Geo | null
  readonly onChange: (g: Geo | null) => void
  /** Sense radi en les reunions: `check_in_here` les refusa (migració 50). */
  readonly withPoint?: boolean
}) {
  const { t } = useTranslation()
  const [results, setResults] = useState<Place[]>([])
  const [searching, setSearching] = useState(false)
  const [locating, setLocating] = useState(false)
  const [failed, setFailed] = useState(false)
  const [coords, setCoords] = useState('')
  // Deixa de buscar quan s'acaba de triar: sense això, el text que hi posa la
  // tria torna a disparar la cerca i la llista reapareix sota el resultat.
  const quiet = useRef(false)

  const point: Point | null = value === null ? null : { lat: value.lat, lng: value.lng }
  const radius = value?.radi_m ?? DEFAULT_RADIUS
  // Derivat i no desat: així esborrar el camp amaga la llista sense que
  // ningú hagi d'escriure cap estat per aconseguir-ho.
  const visible = where.trim().length < MIN_QUERY ? [] : results

  useEffect(() => {
    if (quiet.current) {
      quiet.current = false
      return
    }
    // Sense `setResults([])` dins l'efecte: `visible` ja amaga la llista.
    if (where.trim().length < MIN_QUERY) return

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setSearching(true)
      void searchPlaces(where, controller.signal)
        .then(setResults)
        .finally(() => {
          setSearching(false)
        })
    }, DEBOUNCE_MS)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [where])

  const choose = (place: Place) => {
    quiet.current = true
    onWhere(place.label)
    onChange({ lat: place.lat, lng: place.lng, radi_m: radius })
    setResults([])
    setCoords('')
    setFailed(false)
  }

  const here = async () => {
    setLocating(true)
    setFailed(false)
    try {
      const fix = await getFix()
      onChange({ lat: fix.lat, lng: fix.lng, radi_m: radius })
      setResults([])
      setCoords('')
    } catch {
      setFailed(true)
    } finally {
      setLocating(false)
    }
  }

  return (
    <section className="pb-9">
      <Field label={t('junta.form.where')} {...(withPoint ? { hint: t('junta.geo.hint') } : {})}>
        <div className="relative">
          <input
            type="text"
            value={where}
            placeholder={t('junta.geo.placeholder')}
            autoComplete="off"
            onChange={(e) => {
              onWhere(e.target.value)
            }}
            className={INPUT}
            aria-label={t('junta.form.where')}
            maxLength={120}
          />

          {visible.length === 0 ? null : (
            <ul className="absolute inset-x-0 top-full z-20 max-h-[260px] overflow-y-auto border-[1.5px] border-t-0 border-surface-7 bg-surface-1">
              {visible.map((place) => (
                <li key={`${place.label}${String(place.lat)}${String(place.lng)}`}>
                  <button
                    type="button"
                    onClick={() => {
                      choose(place)
                    }}
                    className="flex min-h-[52px] w-full flex-col items-start gap-1 border-b border-surface-4 px-6 py-5 text-left last:border-b-0"
                  >
                    <span className="text-md font-bold text-fg">{place.label}</span>
                    {place.detail === '' ? null : (
                      <span className="text-sm-lo text-fg-muted">{place.detail}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Field>

      {!withPoint ? null : (
        <>
          {/* Només un cop hi ha punt: un mapa buit al mig d'un formulari no diu res
          i ocupa dos-cents píxels. */}
          {point === null ? (
            <p className="text-sm text-fg-muted [text-wrap:pretty]">
              {searching ? t('junta.geo.searching') : t('junta.geo.noPoint')}
            </p>
          ) : (
            <Suspense
              fallback={
                <Skeleton className="border border-surface-8 bg-surface-2">
                  {/* El mapa és un rectangle ple: la seva silueta també. */}
                  <SkeletonBar w="w-full" h="h-[220px]" />
                </Skeleton>
              }
            >
              <GeoMap
                point={point}
                radius={radius}
                onPick={(p) => {
                  onChange({ lat: p.lat, lng: p.lng, radi_m: radius })
                }}
              />
            </Suspense>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-5">
            <Button
              variant="secondary"
              size="sm"
              className="flex-none"
              disabled={locating}
              onClick={() => {
                void here()
              }}
            >
              {locating ? t('junta.geo.locating') : t('junta.geo.here')}
            </Button>
            {value === null ? null : (
              <>
                <span className="text-sm-lo text-fg-muted tabular-nums">
                  {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onChange(null)
                    setCoords('')
                  }}
                  className="min-h-[48px] flex-none px-3 text-md font-bold text-fg underline underline-offset-2"
                >
                  {t('junta.geo.clear')}
                </button>
              </>
            )}
          </div>

          {failed ? (
            <p
              role="alert"
              className="mt-5 text-sm font-bold text-[var(--ds-warning)] [text-wrap:pretty]"
            >
              {t('junta.geo.noFix')}
            </p>
          ) : null}

          <div className="mt-8">
            <div className="flex items-baseline justify-between gap-5">
              <span className="eyebrow text-fg">{t('junta.geo.radius')}</span>
              <span className="display text-lg tabular-nums text-fg">
                {t('junta.geo.metres', { count: radius })}
              </span>
            </div>
            <input
              type="range"
              min={MIN_RADIUS}
              max={MAX_RADIUS}
              step={10}
              value={radius}
              disabled={value === null}
              aria-label={t('junta.geo.radius')}
              onChange={(e) => {
                const next = Number(e.target.value)
                if (value !== null && Number.isFinite(next)) onChange({ ...value, radi_m: next })
              }}
              className="radius-slider mt-5 w-full disabled:opacity-40"
            />
            <p className="mt-4 text-sm-lo text-fg-muted [text-wrap:pretty]">
              {t('junta.geo.radiusNote')}
            </p>
          </div>

          <div className="mt-8">
            <Field label={t('junta.geo.paste')} hint={t('junta.geo.pasteHint')}>
              <input
                type="text"
                inputMode="decimal"
                value={coords}
                placeholder="40.1234, 1.5678"
                onChange={(e) => {
                  setCoords(e.target.value)
                  const parsed = parsePair(e.target.value)
                  if (parsed !== null) onChange({ ...parsed, radi_m: radius })
                }}
                className={INPUT}
                aria-label={t('junta.geo.paste')}
              />
            </Field>
          </div>
        </>
      )}
    </section>
  )
}

/** Només dos números dins de rang: mig parell seria un altre continent. */
function parsePair(text: string): { readonly lat: number; readonly lng: number } | null {
  const parts = text.split(/[,\s]+/).filter((p) => p !== '')
  if (parts.length !== 2) return null
  const lat = Number(parts[0])
  const lng = Number(parts[1])
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  return { lat, lng }
}
