import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'

import { Cordills } from './Cordills'
import type { Motiu } from './dates'
import { Gomets } from './Gomets'
import { Masia } from './Masia'

/** Qui ve a un pla: cada persona hi penja una peça. */
export interface Gent {
  /** Sense comptar qui mira. */
  readonly altres: number
  readonly jo: boolean
  readonly places: number | null
}

export type Mena =
  | { readonly mena: 'cordills'; readonly motiu: Motiu }
  | { readonly mena: 'masia' }
  | { readonly mena: 'gomets'; readonly dia: string }

/**
 * Omple el que queda entre el títol i el peu, i no en surt mai. Decoració: el nombre de
 * gent ja és escrit a sota del cartell.
 */
export function Guarnit({
  com,
  gent,
  viu = false,
  foto = null,
}: {
  readonly com: Mena
  /** `null` mentre no se sap: un zero no és el mateix que no saber-ho. */
  readonly gent: Gent | null
  readonly viu?: boolean
  readonly foto?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [[ample, alt], setMida] = useState([0, 0])
  // La que es penja mentre es mira cau; la que ja hi era, no.
  const [abans] = useState(gent?.jo ?? true)

  useLayoutEffect(() => {
    const el = ref.current
    if (el === null) return
    const mesura = () => {
      setMida((m) =>
        m[0] === el.clientWidth && m[1] === el.clientHeight ? m : [el.clientWidth, el.clientHeight],
      )
    }
    mesura()
    if (typeof ResizeObserver !== 'function') return
    const mira = new ResizeObserver(mesura)
    mira.observe(el)
    return () => {
      mira.disconnect()
    }
  }, [])

  const { altres, jo, places } = gent ?? { altres: 0, jo: false, places: null }
  const mides = { ample, alt, gent: altres, jo }
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-mena={com.mena}
      className={`guarnit ${viu ? 'viu' : ''} ${jo && !abans ? 'nova' : ''}`}
    >
      {foto}
      {ample === 0 || alt === 0 ? null : (
        <svg width={ample} height={alt}>
          {com.mena === 'cordills' ? (
            <Cordills {...mides} motiu={com.motiu} />
          ) : com.mena === 'masia' ? (
            <Masia {...mides} places={places} viu={viu} />
          ) : (
            <Gomets {...mides} dia={com.dia} sobreFoto={foto !== null} />
          )}
        </svg>
      )}
    </div>
  )
}
