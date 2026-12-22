import { type CSSProperties, type ReactNode, useState } from 'react'

import { useFoto } from '@/ui/useFoto'

import { ample } from './lletra'
import { Titol } from './Titol'
import type { Tinta } from './tinta'

/** L'amplada en em de la línia més llarga. */
const mesLlarga = (text: string) => Math.max(...text.split('\n').map(ample))

/**
 * Tot en `cqw`, perquè el petit i el gran siguin el mateix dibuix. El que ve va a una
 * tinta i el record a color. Sense foto, el número del dia.
 */
export function Cartell({
  id,
  titol,
  as,
  tinta,
  foto = null,
  dia,
  esquerra,
  dreta,
  segell = null,
  alt,
  prioritat = false,
  className = '',
  children,
}: {
  /** L'esdeveniment, perquè el vol cap a la fitxa trobi d'on surt i on torna. */
  readonly id?: string
  readonly titol: string
  readonly as?: 'h1' | 'h2' | 'h3'
  readonly tinta: Tinta
  readonly foto?: string | null
  /** El número del dia, quan no hi ha foto. */
  readonly dia?: string
  /** La línia de dalt: el dia a un costat i l'hora a l'altre. */
  readonly esquerra: ReactNode
  readonly dreta: ReactNode
  readonly segell?: string | null
  readonly alt?: number
  /** El de dalt de tot: la foto es demana abans que les altres. */
  readonly prioritat?: boolean
  readonly className?: string
  readonly children?: ReactNode
}) {
  const [trencada, setTrencada] = useState<string | null>(null)
  const ambFoto = foto !== null && foto !== trencada
  const { ref, src, fet } = useFoto<HTMLDivElement>(ambFoto ? foto : null, prioritat)

  return (
    <div ref={ref} data-cartell={id} data-tinta={tinta} className={`cartell ${className}`}>
      {ambFoto ? (
        <img
          src={src}
          alt=""
          decoding="async"
          fetchPriority={prioritat ? 'high' : 'auto'}
          onLoad={fet}
          onError={() => {
            fet()
            setTrencada(foto)
          }}
          className="cartell-foto"
        />
      ) : dia === undefined ? null : (
        <span aria-hidden="true" className="cartell-dia" data-dia={dia} />
      )}
      <div className="cartell-dins">
        <p className="cartell-dades">
          <span>{esquerra}</span>
          <span>{dreta}</span>
        </p>
        <Titol
          text={titol}
          {...(as === undefined ? {} : { as })}
          {...(alt === undefined ? {} : { alt })}
        />
      </div>
      {children}
      {segell === null ? null : (
        <span className="segell" style={{ '--em': mesLlarga(segell) } as CSSProperties}>
          {segell}
        </span>
      )}
    </div>
  )
}
