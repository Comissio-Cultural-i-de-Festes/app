import type { ReactNode } from 'react'

/**
 * Els deu adhesius.
 *
 * RETALLATS I A DUES TINTES, amb la vora crema que deixa la màquina quan talla.
 * Eren deu icones d'un sol traç, i una guanyada i una pendent es diferenciaven per
 * un gris: no hi havia res a voler tenir. Un adhesiu és una cosa, té forma pròpia
 * i s'enganxa a algun lloc, que és el que fa el perfil.
 *
 * Els colors van escrits i no per token: és un objecte imprès i no canvia de nit.
 * El que hi posa és el dibuix i no text de la pantalla —«A MUNTAR», «DIES»—, i
 * per això no es tradueix; el nom de debò el diu qui el pinta.
 *
 * `buit` és el mateix retall sense tinta: el forat que té el que encara no hi és.
 */

const V = '#db0815'
const C = '#fff9ef'
const N = '#1b1412'

export type Adhesiu = (props: { readonly nivell?: number | undefined }) => ReactNode

/** Una forma, amb la vora del retall. */
function Tall({ d, tinta }: { readonly d: string; readonly tinta: string }) {
  return (
    <>
      <path className="tall" d={d} fill={C} stroke={C} strokeWidth="13" strokeLinejoin="round" />
      <path className="tinta" d={d} fill={tinta} />
    </>
  )
}

function Mot({
  x,
  y,
  mida,
  tinta = C,
  gir = 0,
  children,
}: {
  readonly x: number
  readonly y: number
  readonly mida: number
  readonly tinta?: string
  readonly gir?: number
  readonly children: string
}) {
  return (
    <text
      className="tinta"
      x={x}
      y={y}
      fontFamily="var(--ds-font-display)"
      fontWeight="700"
      fontSize={mida}
      fill={tinta}
      textAnchor="middle"
      transform={gir === 0 ? undefined : `rotate(${String(gir)} ${String(x)} ${String(y)})`}
    >
      {children}
    </text>
  )
}

const rodona = (x: number, y: number, r: number) =>
  `M${String(x - r)} ${String(y)}a${String(r)} ${String(r)} 0 1 0 ${String(r * 2)} 0a${String(r)} ${String(r)} 0 1 0 ${String(-r * 2)} 0Z`

const estrella = (puntes: number, fora: number, dins: number) =>
  `M${Array.from({ length: puntes * 2 }, (_, i) => {
    const a = (Math.PI * i) / puntes - Math.PI / 2
    const r = i % 2 === 0 ? fora : dins
    return `${(60 + r * Math.cos(a)).toFixed(1)} ${(60 + r * Math.sin(a)).toFixed(1)}`
  }).join('L')}Z`

export const Primera: Adhesiu = () => (
  <>
    <Tall d={rodona(60, 60, 52)} tinta={V} />
    <Mot x={60} y={84} mida={74}>
      1a
    </Mot>
    <path className="tinta" d="M24 34a44 44 0 0 1 72 0" fill="none" stroke={C} strokeWidth="3" />
  </>
)

/** Porta el nivell més alt que has fet: cinc, deu o vint-i-cinc. */
export const Activitats: Adhesiu = ({ nivell = 5 }) => (
  <>
    <Tall d={estrella(14, 55, 44)} tinta={N} />
    <Mot x={60} y={nivell > 9 ? 82 : 88} mida={nivell > 9 ? 64 : 82}>
      {String(nivell)}
    </Mot>
  </>
)

export const CapDeSetmana: Adhesiu = () => (
  <>
    <Tall d="M60 8L112 52H98V110H22V52H8Z" tinta={V} />
    <Mot x={44} y={96} mida={52}>
      2
    </Mot>
    <Mot x={76} y={92} mida={24}>
      DIES
    </Mot>
  </>
)

export const DeTot: Adhesiu = () => (
  <>
    <Tall d={rodona(42, 46, 32)} tinta={V} />
    <Tall d={rodona(78, 46, 32)} tinta={N} />
    <Tall d={rodona(60, 78, 32)} tinta={C} />
    <path className="tinta" d={rodona(60, 78, 31)} fill="none" stroke={V} strokeWidth="3" />
    <Mot x={38} y={41} mida={23}>
      DE
    </Mot>
    <Mot x={82} y={41} mida={23}>
      TOT
    </Mot>
    <Mot x={60} y={94} mida={46} tinta={V}>
      3
    </Mot>
  </>
)

export const AlVolant: Adhesiu = () => (
  <>
    <Tall d={rodona(60, 60, 53)} tinta={N} />
    <path className="tinta" d={rodona(60, 60, 38)} fill={C} />
    <path className="tinta" d="M22 58Q60 40 98 58L96 70L74 66L70 97H50L46 66L24 70Z" fill={N} />
    <path className="tinta" d={rodona(60, 62, 11)} fill={V} />
  </>
)

export const AMuntar: Adhesiu = () => (
  <>
    <Tall d="M6 38L114 22V82L6 98Z" tinta={N} />
    <path
      className="tinta"
      d="M6 38l12-1.8L6 56zM30 34.500l20-3L6 82V68zM62 29.700l20-3-68 70-8 1.200v-9zM94 25l20-3-70 70.500-20 3zM114 34v20L76 88l-20 2.700zM114 66v16l-26 4z"
      fill={V}
    />
    <path className="tinta" d="M18 47L102 35V74L18 86Z" fill={N} />
    <Mot x={60} y={70} mida={24} gir={-8}>
      A MUNTAR
    </Mot>
  </>
)

export const Copilot: Adhesiu = () => (
  <>
    <Tall d="M10 30H110V90H10Z" tinta={V} />
    <path className="tinta" d="M20 68h14m10 0h14m10 0h14m10 0h10" stroke={C} strokeWidth="5" />
    <Mot x={60} y={56} mida={24}>
      COPILOT
    </Mot>
  </>
)

export const VaSerIdeaMeva: Adhesiu = () => (
  <>
    <Tall d="M8 14H112V82H64L40 112V82H8Z" tinta={V} />
    <Mot x={60} y={46} mida={33}>
      IDEA
    </Mot>
    <Mot x={60} y={75} mida={33}>
      MEVA
    </Mot>
  </>
)

export const EntradaISortida: Adhesiu = () => (
  <>
    <Tall d="M8 18H56V102H8ZM64 18H112V102H64Z" tinta={N} />
    <path
      className="tinta"
      d="M20 48h6m12 0h6M20 68q12 14 24 0M76 50h8m10 0h8M78 76q10-10 22 0"
      stroke={C}
      strokeWidth="4"
      fill="none"
      strokeLinecap="round"
    />
  </>
)

export const DeLesPrimeres: Adhesiu = () => <Tall d="M70 2L16 66H50L40 118L104 48H66Z" tinta={N} />
