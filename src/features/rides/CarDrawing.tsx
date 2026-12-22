import { useTranslation } from 'react-i18next'

import { MemberLink } from '@/features/member/MemberLink'
import { Avatar } from '@/ui/Avatar/Avatar'

import type { Ride } from './api'

/**
 * El cotxe de costat i, a sota, en una fila, qui condueix i els seients. Una
 * llista de noms diu qui; el dibuix diu qui va amb qui.
 *
 * La bombolla és l'avatar i no la foto de la porta: no canvia qui pot veure la
 * cara de cadascú.
 */

export function CarDrawing({
  ride,
  meId,
  from,
}: {
  readonly ride: Ride
  readonly meId: string
  /** Com es diu aquesta pantalla, per a la fletxa de tornar del perfil. */
  readonly from: string
}) {
  const { t } = useTranslation()
  // Primer els més antics, perquè la bombolla d'algú no es mogui quan entra la
  // següent persona. On t'asseus no és informació, però una cara que salta és
  // soroll.
  const riders = [...ride.seats].sort((a, b) => a.created_at.localeCompare(b.created_at))
  const free = Math.max(0, ride.places - riders.length)

  return (
    <div className="mt-7 max-w-[400px]">
      <div className="relative mx-auto h-[92px] w-[220px]">
        {/* El cotxe en si: sostre, carrosseria amb la seva capacitat, dues rodes. */}
        <svg viewBox="0 0 220 92" aria-hidden="true" className="h-[92px] w-[220px] text-fg">
          <path
            d="M14 36h30L64 9q4-6 12-6h64q8 0 13 6l22 27h27q12 0 12 12v22q0 6-6 6H12q-6 0-6-6V44q0-8 8-8Z"
            fill="currentColor"
          />
          <path d="M74 14h28v20H59ZM112 14h30l17 20h-47Z" className="fill-[var(--ds-bg-app)]" />
          <circle
            cx="54"
            cy="76"
            r="14"
            fill="currentColor"
            className="stroke-[var(--ds-bg-app)]"
            strokeWidth="5"
          />
          <circle
            cx="168"
            cy="76"
            r="14"
            fill="currentColor"
            className="stroke-[var(--ds-bg-app)]"
            strokeWidth="5"
          />
        </svg>
        <p className="display absolute top-[41px] left-1/2 -translate-x-1/2 text-d-xs whitespace-nowrap text-app">
          {t('rides.capacity', { count: ride.places + 1 })}
        </p>
      </div>

      {/* Cinc places a 56 px fan 280, que és el que hi ha a un mòbil de 320. */}
      <ul className="mt-6 flex justify-center">
        <Bubble
          userId={ride.driver_id}
          from={from}
          src={ride.driver?.avatar_url ?? null}
          name={ride.driver_id === meId ? t('rides.you') : (ride.driver?.nombre ?? '')}
          role={t('rides.drives')}
          ringed
        />
        {riders.map((rider) => {
          const isMe = rider.user_id === meId
          return (
            <Bubble
              key={rider.user_id}
              userId={rider.user_id}
              from={from}
              src={rider.profiles?.avatar_url ?? null}
              name={isMe ? t('rides.you') : (rider.profiles?.nombre ?? '')}
              role={rider.estat === 'convidat' ? t('rides.held') : undefined}
              ringed={isMe}
              highlight={isMe}
              // Un seient reservat es veu atenuat: algú el guarda, i ningú no ha
              // dit que aquella persona vingui.
              faded={rider.estat === 'convidat'}
            />
          )
        })}
        {Array.from({ length: free }, (_, index) => (
          <Empty key={`free-${String(index)}`} />
        ))}
      </ul>
    </div>
  )
}

/**
 * Una cara del cotxe, i la porta al perfil de qui és.
 *
 * L'enllaç embolcalla la bombolla sencera —cara, nom i la paraula «condueix»—
 * i no només la imatge: a 46 px, un objectiu que és només la cara es falla, i
 * el nom de sota és el que la gent mira.
 */
function Bubble({
  userId,
  from,
  src,
  name,
  role,
  ringed = false,
  highlight = false,
  faded = false,
}: {
  readonly userId: string
  readonly from: string
  readonly src: string | null
  readonly name: string
  readonly role?: string | undefined
  readonly ringed?: boolean
  readonly highlight?: boolean
  readonly faded?: boolean
}) {
  return (
    <li className={`flex w-[56px] flex-none justify-center ${faded ? 'opacity-55' : ''}`}>
      <MemberLink
        userId={userId}
        label={from}
        className="flex w-full flex-col items-center text-fg no-underline"
      >
        <span
          className={
            'block rounded-full ' + (ringed ? 'outline-2 outline-offset-2 outline-brand' : '')
          }
        >
          <Avatar src={src} size={46} />
        </span>
        <span className="mt-4 block w-full truncate text-center text-xs font-bold">
          <span className={highlight ? 'text-[var(--ds-brand-label-hi)]' : ''}>{name}</span>
        </span>
        {role === undefined ? null : (
          <span
            className={
              'block text-center text-xs font-bold whitespace-nowrap ' +
              (faded ? 'text-[var(--ds-text-muted-lo)]' : 'text-brand-accent')
            }
          >
            {role}
          </span>
        )}
      </MemberLink>
    </li>
  )
}

function Empty() {
  const { t } = useTranslation()
  return (
    <li className="flex w-[56px] flex-none flex-col items-center">
      <span
        aria-hidden="true"
        className="grid size-[46px] place-items-center rounded-full border-2 border-dashed border-current text-xl text-fg-muted"
      >
        +
      </span>
      <span className="mt-4 block text-center text-xs font-semibold whitespace-nowrap text-fg-muted">
        {t('rides.freeSeat')}
      </span>
    </li>
  )
}
