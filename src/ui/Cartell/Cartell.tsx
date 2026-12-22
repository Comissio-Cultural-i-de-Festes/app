import { type ReactNode, useState } from 'react'

import { useFoto } from '@/ui/useFoto'

import { Titol } from './Titol'
import type { Tinta } from './tinta'

/**
 * Un pla, imprès.
 *
 * TOT EN `cqw`. El cartell es mesura amb la seva pròpia amplada i no amb la
 * pantalla: el petit de la paret i el gran de la fitxa són el mateix dibuix a
 * dues mides, i per això l'un pot créixer fins a ser l'altre sense que res canviï
 * de lloc pel camí.
 *
 * EL QUE VE ÉS TINTA; EL QUE HAS VISCUT ÉS COLOR. La foto d'un pla que encara no
 * ha passat s'imprimeix a una tinta: és una promesa, i a més fa que una foto
 * fosca de mòbil i una de bona semblin del mateix lloc. Multiplicar sobre el
 * vermell només pot enfosquir-lo, o sigui que el títol crema es llegeix sobre
 * qualsevol foto. Les del record surten senceres, a tot color (`Record`).
 *
 * SENSE FOTO TAMBÉ ÉS UN CARTELL. Hi va el número del dia, gegant i mig sortit
 * del paper. No és un «sense imatge»: és l'altra manera de fer-lo.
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
  readonly segell?: ReactNode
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
      {segell === null ? null : <span className="segell">{segell}</span>}
    </div>
  )
}
