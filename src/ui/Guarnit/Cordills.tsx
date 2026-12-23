import type { ReactNode } from 'react'

import type { Motiu } from './dates'
import { Estel, Peca, Retall } from './dibuix'
import { atzar, C, C2, delMig, N, N2, rodona, tallDe, V, V2 } from './mides'

export function Cordills({
  ample,
  alt,
  gent,
  jo,
  motiu,
}: {
  readonly ample: number
  readonly alt: number
  /** Sense comptar qui mira. */
  readonly gent: number
  readonly jo: boolean
  readonly motiu: Motiu
}) {
  const tall = tallDe(ample, alt, gent + 1)
  if (tall === null || gent + (jo ? 1 : 0) === 0) return null
  const { k, per, files } = tall
  const r = atzar(11)
  const cau = 8 * k
  const panxa = Math.min(24, alt * 0.13)
  const fils: ReactNode[] = []
  const peces: ReactNode[] = []
  let meva: ReactNode = null
  let queden = gent

  for (let f = 0; f < files; f++) {
    // La primera plaça del primer cordill és sempre la de qui mira.
    const llocs = delMig(per).slice(f === 0 ? 1 : 0)
    if (f > 0 && queden <= 0) break
    const y = 3 + cau + f * 60 * k
    const puja = f % 2 === 0 ? -1 : 1
    const [ya, yb] = [y + cau * puja, y - cau * puja]
    const punt = (u: number) => ({
      x: -8 + (ample + 16) * u,
      y: ya + (yb - ya) * u + 4 * panxa * u * (1 - u),
      gir: ((Math.atan2(yb - ya + 4 * panxa * (1 - 2 * u), ample) * 180) / Math.PI) * 0.6,
    })
    fils.push(
      <path
        key={f}
        d={`M-8 ${String(ya)}Q${String(ample / 2)} ${String((ya + yb) / 2 + 2 * panxa)} ${String(ample + 8)} ${String(yb)}`}
        fill="none"
        stroke={C}
        strokeWidth="2"
      />,
    )
    const girs = Array.from({ length: per }, () => (r() - 0.5) * 9)
    const posa = (j: number, mida: number, dibuix: ReactNode, classe = '') => {
      const p = punt((j + 0.5) / per)
      return (
        <Peca
          key={`${String(f)}-${String(j)}`}
          {...p}
          gir={p.gir + (girs[j] ?? 0)}
          k={mida}
          ordre={j}
          classe={classe}
        >
          {dibuix}
        </Peca>
      )
    }
    if (f === 0 && jo) {
      meva = posa(delMig(per)[0] ?? 0, Math.max(k, 0.7) * 1.2, <Meva motiu={motiu} />, 'teva')
    }
    for (const j of llocs.slice(0, queden))
      peces.push(posa(j, k, <Forma motiu={motiu} i={f * 5 + j} />))
    queden -= llocs.length
  }

  return (
    <g className="cordill">
      {fils}
      {peces}
      {meva}
    </g>
  )
}

// ── el que penja, des de (0,0) cap avall ─────────────────────────────────────

const CUA = 'M-16 0H16V44L0 32L-16 44Z'
const PUNXA = 'M-17 0H17L0 42Z'
const RECTE = 'M-15 0H15V36H-15Z'
const BOLA = rodona(0, 22, 15)
const AVET = 'M0 4L11 20H6L15 35H3V41H-3V35H-15L-6 20H-11Z'
const TIO = 'M-6 15H19V32H-6Z'
const CARA = rodona(-7, 23, 11)
const BARRETINA = 'M-19 17C-18 5-4 1 6 7C9 9 9 13 5 14C-2 10-6 12 5 17Z'
const MASCARA = 'M-21 10C-21-2-8 1 0 7C8 1 21-2 21 10C21 25 9 27 4 20Q0 15-4 20C-9 27-21 25-21 10Z'
const ULLS = 'M-16 11C-12 18-6 17-5 12C-8 6-13 6-16 11ZM16 11C12 18 6 17 5 12C8 6 13 6 16 11Z'
const SARDINA = 'M0 0C9 8 9 26 3 34L10 43H-10L-3 34C-9 26-9 8 0 0Z'
const LLIBRE = 'M-14 3H14V37H-14Z'
const FANAL = 'M-9 5C-19 12-19 28-9 35H9C19 28 19 12 9 5Z'
const CASTANYA = 'M0 1C5 9 18 13 17 26C16 36 7 39 0 39C-7 39-16 36-17 26C-18 13-5 9 0 1Z'
const FULLA = 'M0 5C15 11 15 28 0 42C-15 28-15 11 0 5Z'
const PAPERINA = 'M-15 12H15L0 44Z'

const Fil = ({ l = 4 }: { readonly l?: number }) => (
  <path d={`M0-3V${String(l)}`} stroke={C} strokeWidth="2" />
)

const ROSA = Array.from({ length: 5 }, (_, i) => {
  const a = (Math.PI * 2 * i) / 5 - Math.PI / 2
  return rodona(Math.round(Math.cos(a) * 80) / 10, 16 + Math.round(Math.sin(a) * 80) / 10, 7)
}).join('')

function Forma({ motiu, i }: { readonly motiu: Motiu; readonly i: number }) {
  const tres = i % 3
  if (motiu === 'nadal') {
    if (tres === 1)
      return (
        <>
          <Fil />
          <Retall d={AVET} tinta={N} />
        </>
      )
    if (tres === 2)
      return (
        <>
          <path d="M-9-3V12M13-3V16" stroke={C} strokeWidth="2" />
          <Retall d={TIO} tinta={N} />
          <Retall d={CARA} tinta={C} />
          <path d={`${rodona(-11, 22, 1.6)}${rodona(-4, 22, 1.6)}`} fill={N} />
          <path d="M-11 27Q-7.5 31-4 27" fill="none" stroke={V} strokeWidth="2" />
          <Retall d={BARRETINA} tinta={V} />
        </>
      )
    return (
      <>
        <Fil l={8} />
        <Retall d={BOLA} tinta={V} />
        <path d="M-14 24Q-7 17 0 23T14 22" fill="none" stroke={C} strokeWidth="3" />
      </>
    )
  }
  if (motiu === 'carnestoltes') {
    if (tres === 1)
      return (
        <>
          <Retall d={SARDINA} tinta={C} />
          <path d={rodona(0, 9, 2)} fill={N} />
          <path d="M-5 16Q0 20 5 16M-5 23Q0 27 5 23" fill="none" stroke={V} strokeWidth="2" />
        </>
      )
    return (
      <>
        <Fil l={6} />
        <Retall d={MASCARA} tinta={tres === 0 ? V : N} />
        <path d={ULLS} fill={C} />
      </>
    )
  }
  if (motiu === 'santjordi') {
    if (tres === 1)
      return (
        <>
          <Fil />
          <Retall d={LLIBRE} tinta={N} />
          <path d="M-14 3H-9V37H-14Z" fill={C2} />
          <path d="M-4 12H9M-4 18H5" stroke={C} strokeWidth="3" />
        </>
      )
    return (
      <>
        <path d="M0 20V46" stroke={C} strokeWidth="7" strokeLinecap="round" />
        <path d="M0 20V45" stroke={N} strokeWidth="3" />
        <Retall d={ROSA} tinta={V} />
        <path d={rodona(0, 16, 4)} fill={C} />
      </>
    )
  }
  if (motiu === 'santjoan') {
    const t = [C, V, N][tres] ?? C
    return (
      <>
        <Fil l={6} />
        <Retall d={FANAL} tinta={t} />
        <path d="M-9 1H9V6H-9ZM-9 34H9V39H-9Z" fill={t === V ? N : V} />
        <path d="M-15 15H15M-15 25H15" stroke={t === C ? C2 : t === V ? V2 : N2} strokeWidth="2" />
      </>
    )
  }
  if (motiu === 'castanyada') {
    if (tres === 1)
      return (
        <>
          <Fil l={6} />
          <Retall d={FULLA} tinta={V} />
          <path d="M0 10V38M0 20L8 14M0 20L-8 14M0 30L8 24M0 30L-8 24" stroke={C} strokeWidth="2" />
        </>
      )
    if (tres === 2)
      return (
        <>
          <Fil l={6} />
          <path
            d={`${rodona(-6, 11, 6)}${rodona(6, 11, 6)}${rodona(0, 7, 6)}`}
            fill={N}
            stroke={C}
            strokeWidth="3"
          />
          <Retall d={PAPERINA} tinta={C} />
          <path d="M-9 25L9 13" stroke={V} strokeWidth="3" />
        </>
      )
    return (
      <>
        <Retall d={CASTANYA} tinta={N} />
        <path d="M-17 29C-8 25 8 25 17 29C14 37 6 39 0 39C-6 39-14 37-17 29Z" fill={C2} />
      </>
    )
  }
  const t = [C, V, C, N, C, V][i % 6] ?? C
  return (
    <>
      <Retall d={[PUNXA, CUA, RECTE][(i * 7) % 3] ?? CUA} tinta={t} />
      <path
        d={(i * 7) % 3 === 2 ? 'M-15 0H15V4H-15Z' : 'M-16 0H16V4H-16Z'}
        fill={t === C ? C2 : t === V ? V2 : N2}
      />
    </>
  )
}

/** La de qui mira: crema, amb l'estel vermell. */
function Meva({ motiu }: { readonly motiu: Motiu }) {
  const d = {
    festa: CUA,
    castanyada: CASTANYA,
    nadal: rodona(0, 22, 17),
    carnestoltes: 'M-18 0H18V40H-18Z',
    santjordi: 'M-18 0H18V40H-18Z',
    santjoan: FANAL,
  }[motiu]
  return (
    <>
      <Retall d={d} tinta={C} />
      <Estel y={motiu === 'festa' ? 17 : motiu === 'castanyada' ? 24 : 20} k={1.25} tinta={V} />
    </>
  )
}
