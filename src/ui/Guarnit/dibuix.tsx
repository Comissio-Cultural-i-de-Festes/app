import type { CSSProperties, ReactNode } from 'react'

import { C } from './mides'

const ESTEL =
  'M0-10C1.6-3.4 3.4-1.6 10 0C3.4 1.6 1.6 3.4 0 10C-1.6 3.4-3.4 1.6-10 0C-3.4-1.6-1.6-3.4 0-10Z'

/** L'estel del logo només surt a la peça de qui mira. */
export function Estel({ y = 0, k, tinta }: { y?: number; k: number; tinta: string }) {
  return <path d={ESTEL} transform={`translate(0 ${String(y)}) scale(${String(k)})`} fill={tinta} />
}

export function Retall({ d, tinta }: { readonly d: string; readonly tinta: string }) {
  return (
    <path
      d={d}
      fill={tinta}
      stroke={C}
      strokeWidth="5"
      strokeLinejoin="round"
      paintOrder="stroke"
    />
  )
}

const r1 = (x: number) => String(Math.round(x * 10) / 10)

export function Peca({
  x,
  y,
  gir = 0,
  k = 1,
  ordre = 0,
  classe = '',
  children,
}: {
  readonly x: number
  readonly y: number
  readonly gir?: number
  readonly k?: number
  /** Desfasa el balanceig de cada peça. */
  readonly ordre?: number
  readonly classe?: string
  readonly children: ReactNode
}) {
  return (
    <g transform={`translate(${r1(x)} ${r1(y)}) rotate(${r1(gir)}) scale(${String(k)})`}>
      <g className={`peca ${classe}`} style={{ '--i': ordre % 8 } as CSSProperties}>
        {children}
      </g>
    </g>
  )
}
