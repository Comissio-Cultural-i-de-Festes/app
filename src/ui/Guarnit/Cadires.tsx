import { Estel, Peca } from './dibuix'
import { C, delMig, V } from './mides'

const COS = 'M-14-31H14V-15H-14ZM-15 0H15L18 8H-18Z'
const POTES = 'M-13-30L-15 25M13-30L15 25M-9 3L-13 20M9 3L13 20'

/** Persones, cadires per fila i mida. Més enllà de l'última, la sala és plena. */
const SALES = [
  [16, 8, 1],
  [42, 14, 0.62],
  [120, 24, 0.38],
] as const

export function Cadires({ gent, jo }: { readonly gent: number; readonly jo: boolean }) {
  if (gent + (jo ? 1 : 0) === 0) return null
  const [cap, per, k] = SALES.find(([c]) => gent < c) ?? SALES[2]
  const files = Math.ceil(Math.min(gent + 1, cap) / per)
  const pas = 46 * k
  const alt = Math.ceil(34 * k + (files - 1) * pas + 28 * k)
  const ample = 350
  const w = (ample - 36 * k) / (per - 0.5)
  // La primera, al mig de la fila del davant, és la de qui mira.
  const llocs = Array.from({ length: files }, (_, f) => delMig(per).map((c) => [f, c] as const))
    .flat()
    .slice(0, Math.min(gent + 1, cap))
  const posa = ([f, c]: readonly [number, number], i: number) => {
    const meva = i === 0
    const tinta = meva ? V : 'currentColor'
    return (
      <Peca
        key={i}
        x={18 * k + c * w + (f % 2 === 1 ? w / 2 : 0)}
        y={34 * k + (files - 1 - f) * pas}
        k={k}
        classe={meva ? 'teva' : ''}
      >
        <path
          d={`${COS}${POTES}`}
          fill="none"
          stroke="var(--ds-bg-app)"
          strokeWidth="8"
          strokeLinejoin="round"
        />
        <path d={POTES} fill="none" stroke={tinta} strokeWidth="3" strokeLinecap="round" />
        <path d={COS} fill={tinta} />
        {meva ? <Estel y={-23} k={0.7} tinta={C} /> : null}
      </Peca>
    )
  }
  return (
    <svg
      viewBox={`0 0 ${String(ample)} ${String(alt)}`}
      aria-hidden="true"
      className="guarnit-sala mt-6 block w-full text-fg"
    >
      {/* Del fons al davant, perquè cadascuna tapi la de darrere. */}
      {llocs
        .map((lloc, i) => ({ lloc, i }))
        .filter(({ i }) => i > 0 || jo)
        .sort((a, b) => b.lloc[0] - a.lloc[0])
        .map(({ lloc, i }) => posa(lloc, i))}
    </svg>
  )
}
