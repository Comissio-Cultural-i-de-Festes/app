import type { AttendanceState } from '@/lib/model'
import type { EventRow } from '@/lib/schema'

import { CartellDe } from './CartellDe'
import { Destapa } from './Tapat'

export type PlaDeFitxa = Pick<
  EventRow,
  'id' | 'titulo' | 'tipo' | 'starts_at' | 'ends_at' | 'teaser'
>

/**
 * El cartell de dalt de la fitxa.
 *
 * A part perquè el dibuixen dos: la fitxa, i la còpia que hi vola des de la paret
 * (`vol.tsx`). Si no són el mateix component, en aterrar es nota el salt.
 */
export function CartellFitxa({
  event,
  foto,
  mine,
  left,
  now,
  as,
  destapa = false,
}: {
  readonly event: PlaDeFitxa
  readonly foto: string | null
  readonly mine: AttendanceState | null
  readonly left: number | null
  readonly now: number
  readonly as?: 'h1' | 'h2'
  /** S'acaba de poder dir mentre es mirava: el full cau. */
  readonly destapa?: boolean
}) {
  return (
    <CartellDe
      event={event}
      foto={foto}
      mine={mine}
      left={left}
      now={now}
      alt={0.86}
      prioritat
      className="cartell-fitxa"
      {...(as === undefined ? {} : { as })}
    >
      {destapa ? <Destapa event={event} /> : null}
    </CartellDe>
  )
}
