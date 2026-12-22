import { useTranslation } from 'react-i18next'

import { MemberLink } from '@/features/member/MemberLink'
import { Avatar } from '@/ui/Avatar/Avatar'

import type { Ride } from './api'

/**
 * Un cotxe, amb la gent que hi va al voltant.
 *
 * La idea és de la presidència: una llista de noms diu qui, i un dibuix diu
 * qui va amb qui, que és el que tothom vol saber abans d'un trajecte de dues
 * hores.
 *
 * La geometria és fixa i no es calcula, a propòsit. Cinc places (el conductor
 * a l'esquerra i quatre seients al voltant del cotxe) és exactament el que
 * ofereix el formulari, així que no hi ha cap disposició a resoldre ni cap cas
 * on una sisena bombolla hagi d'anar a algun lloc lleig. Si el nombre de
 * seients mai passa de quatre, aquest és el fitxer que s'ha d'actualitzar.
 *
 * La bombolla és l'avatar i no la foto de la porta. Es veu igual i no canvia
 * res sobre qui pot veure la cara de cadascú.
 */

/**
 * On es col·loca cada bombolla, dins la caixa que deixa el marge a 390 px.
 *
 * El disseny dibuixa la caixa de 220 d'alçada. Aquí en fa 244 perquè una
 * bombolla de baix pot portar una segona línia («guardada») que el disseny
 * no havia d'encabir mai, i sense espai aquesta etiqueta cauria sobre els
 * fets de sota.
 */
/**
 * El dibuix es va fer a 350 px. Els llocs són una part de l'amplada i no píxels: amb
 * píxels, a un mòbil de 320 el seient de la dreta se'n sortia.
 */
const pct = (left: number) => `${String((left / 350) * 100)}%`

const DRIVER = { left: 14, top: 0, size: 56 }
const SEATS = [
  { left: 152, top: 4 },
  { left: 282, top: 4 },
  { left: 86, top: 180 },
  { left: 216, top: 180 },
] as const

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
    <div className="relative mt-7 h-[276px] max-w-[400px]">
      {/* El cotxe en si: sostre, carrosseria amb la seva capacitat, dues rodes. */}
      <svg
        viewBox="0 0 220 92"
        aria-hidden="true"
        className="absolute top-[82px] left-1/2 h-[92px] w-[220px] -translate-x-1/2 text-fg"
      >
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
      <p className="display absolute top-[123px] left-1/2 -translate-x-1/2 text-d-xs whitespace-nowrap text-app">
        {t('rides.capacity', { count: ride.places + 1 })}
      </p>

      <Bubble
        left={DRIVER.left}
        top={DRIVER.top}
        size={DRIVER.size}
        userId={ride.driver_id}
        from={from}
        src={ride.driver?.avatar_url ?? null}
        name={ride.driver_id === meId ? t('rides.you') : (ride.driver?.nombre ?? '')}
        role={t('rides.drives')}
        ringed
      />

      {SEATS.map((slot, index) => {
        const rider = riders[index]
        if (rider !== undefined) {
          const isMe = rider.user_id === meId
          return (
            <Bubble
              key={rider.user_id}
              left={slot.left}
              top={slot.top}
              size={46}
              userId={rider.user_id}
              from={from}
              src={rider.profiles?.avatar_url ?? null}
              name={isMe ? t('rides.you') : (rider.profiles?.nombre ?? '')}
              role={rider.estat === 'convidat' ? t('rides.held') : undefined}
              ringed={isMe}
              highlight={isMe}
              // Un seient reservat es veu atenuat: algú el guarda, i ningú no ha dit que
              // aquella persona vingui.
              faded={rider.estat === 'convidat'}
            />
          )
        }
        // Una casella buida només es dibuixa mentre queda un seient per omplir. Quatre
        // cercles de traç discontinu sota un cotxe ple es llegirien com quatre
        // persones que falten.
        return index < riders.length + free ? (
          <Empty key={`free-${String(index)}`} left={slot.left} top={slot.top} />
        ) : null
      })}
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
  left,
  top,
  size,
  userId,
  from,
  src,
  name,
  role,
  ringed = false,
  highlight = false,
  faded = false,
}: {
  readonly left: number
  readonly top: number
  readonly size: number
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
    <div
      className={`absolute ${faded ? 'opacity-55' : ''}`}
      style={{ left: pct(left), top, width: size }}
    >
      <MemberLink userId={userId} label={from} className="block text-fg no-underline">
        <span
          className={
            'block rounded-full ' + (ringed ? 'outline-2 outline-offset-2 outline-brand' : '')
          }
        >
          <Avatar src={src} size={size} />
        </span>
        {/* Més ampla que la bombolla i centrada en ella, perquè un nom de pila llarg no
          empenyi el següent. */}
        <span
          className="mt-4 block w-[76px] truncate text-center text-sm font-bold"
          style={{ marginLeft: (size - 76) / 2 }}
        >
          <span className={highlight ? 'text-[var(--ds-brand-label-hi)]' : ''}>{name}</span>
        </span>
        {role === undefined ? null : (
          <span
            className={
              'block w-[76px] text-center text-xs font-bold ' +
              (faded ? 'text-[var(--ds-text-muted-lo)]' : 'text-brand-accent')
            }
            style={{ marginLeft: (size - 76) / 2 }}
          >
            {role}
          </span>
        )}
      </MemberLink>
    </div>
  )
}

function Empty({ left, top }: { readonly left: number; readonly top: number }) {
  const { t } = useTranslation()
  return (
    <div className="absolute" style={{ left: pct(left), top, width: 46 }}>
      <span
        aria-hidden="true"
        className="grid size-[46px] place-items-center rounded-full border-2 border-dashed border-current text-xl text-fg-muted"
      >
        +
      </span>
      <span className="mt-4 -ml-[15px] block w-[76px] text-center text-xs font-semibold text-fg-muted">
        {t('rides.freeSeat')}
      </span>
    </div>
  )
}
