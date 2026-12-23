import { Estel, Retall } from './dibuix'
import { motiuDe } from './dates'
import { C, MEVA, rodona, V } from './mides'

const CADIRA = 'M-13-20H13V-5H-13ZM-14 8H14L17 16H-17Z'

/** La teva peça, quan el pla ja ha passat: es queda a la tira d'aquell dia. */
export function Record({ tipo, starts }: { readonly tipo: string; readonly starts: Date }) {
  const reunio = tipo === 'reunio'
  const { d, y } =
    tipo === 'fiesta'
      ? MEVA[motiuDe(starts)]
      : reunio
        ? { d: CADIRA, y: -12.5 }
        : { d: rodona(0, 0, 17), y: 0 }
  return (
    <svg
      viewBox={tipo === 'fiesta' ? '-24 -5 48 54' : '-24 -25 48 54'}
      aria-hidden="true"
      className="block w-full"
    >
      {reunio ? (
        <>
          <path
            d={`${d}M-12-20L-14 27M12-20L14 27`}
            fill="none"
            stroke={C}
            strokeWidth="8"
            strokeLinejoin="round"
          />
          <path d="M-12-20L-14 27M12-20L14 27" stroke={V} strokeWidth="3" strokeLinecap="round" />
          <path d={d} fill={V} />
        </>
      ) : (
        <Retall d={d} tinta={V} />
      )}
      <Estel y={y} k={reunio ? 0.65 : 1.2} tinta={C} />
    </svg>
  )
}
