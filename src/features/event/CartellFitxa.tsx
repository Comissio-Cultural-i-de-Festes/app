import type { AttendanceState } from '@/lib/model'
import type { EventRow } from '@/lib/schema'
import type { Gent } from '@/ui/Guarnit/Guarnit'

import { CartellDe } from './CartellDe'
import { Destapa } from './Tapat'

export type PlaDeFitxa = Pick<
  EventRow,
  'id' | 'titulo' | 'tipo' | 'starts_at' | 'ends_at' | 'teaser'
>

/** Compartit amb la còpia que vola (`vol.ts`), perquè en aterrar no es noti el salt. */
export function CartellFitxa({
  event,
  foto,
  mine,
  left,
  now,
  as,
  gent = null,
  destapa = false,
}: {
  readonly event: PlaDeFitxa
  readonly foto: string | null
  readonly mine: AttendanceState | null
  readonly left: number | null
  readonly now: number
  readonly as?: 'h1' | 'h2'
  readonly gent?: Gent | null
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
      gent={gent}
      {...(as === undefined ? {} : { as })}
    >
      {destapa ? <Destapa event={event} /> : null}
    </CartellDe>
  )
}
