import type { ReactNode } from 'react'

import { Estel, Peca } from './dibuix'
import { atzar, C, casaDe, enceses, MINIM, N, rodona, V, V2 } from './mides'

export function Masia({
  ample,
  alt,
  gent,
  jo,
  places,
  viu,
}: {
  readonly ample: number
  readonly alt: number
  readonly gent: number
  readonly jo: boolean
  readonly places: number | null
  readonly viu: boolean
}) {
  const casa = casaDe(places ?? gent + 1)
  if (casa === undefined || gent + (jo ? 1 : 0) === 0) return null
  const [fw, fh] = casa.fin
  const [, , mig] = casa.cossos
  const cim = -mig[2] - mig[1] * 0.24
  const k = Math.min(1, ample / 390, (alt - 6) / (-cim + 34))
  if (k < MINIM) return null

  const llocs: { x: number; y: number; arc: boolean }[] = []
  const murs: ReactNode[] = []
  casa.cossos.forEach((cos, n) => {
    const [x, w, h, cols, files] = cos
    const dues = cos === mig
    const [a, b] = dues ? [-h, -h] : n === 0 ? [-h + 16, -h] : [-h, -h + 16]
    murs.push(
      dues ? (
        <g key={n}>
          <path
            d={`M${String(x + w * 0.72)} ${String(-h)}V${String(cim - 16)}h16V${String(-h)}Z`}
            fill={V}
            stroke={N}
            strokeWidth="2"
          />
          <path d={`M${String(x + w * 0.72 - 4)} ${String(cim - 20)}h24v6h-24Z`} fill={C} />
          <path
            d={`M${String(x)} 0V${String(-h)}L${String(x + w / 2)} ${String(cim)}L${String(x + w)} ${String(-h)}V0Z`}
            fill={V}
            stroke={N}
            strokeWidth="3"
          />
          <path
            d={`M${String(x - 11)} ${String(-h + 5)}L${String(x + w / 2)} ${String(cim - 5)}L${String(x + w + 11)} ${String(-h + 5)}`}
            fill="none"
            stroke={C}
            strokeWidth="8"
            strokeLinejoin="round"
          />
        </g>
      ) : (
        <g key={n}>
          <path
            d={`M${String(x)} 0V${String(a)}L${String(x + w)} ${String(b)}V0Z`}
            fill={V2}
            stroke={N}
            strokeWidth="3"
          />
          <path
            d={`M${String(x - 7)} ${String(a)}L${String(x + w + 7)} ${String(b)}`}
            stroke={C}
            strokeWidth="7"
          />
        </g>
      ),
    )
    const dalt = -h + (dues ? 14 : 28)
    const pas = (-8 - dalt) / files
    for (let f = 0; f < files; f++) {
      for (let c = 0; c < cols; c++) {
        const px = x + ((c + 0.5) * w) / cols
        const portal = dues && f === files - 1 && Math.abs(px - x - w / 2) < 17 + fw / 2
        if (!portal) llocs.push({ x: px, y: dalt + (f + 0.5) * pas, arc: dues && f === 0 })
      }
    }
  })

  // S'encenen sense ordre, com en una casa.
  const r = atzar(casa.cap)
  const altres = llocs
    .map((l) => ({ ...l, sort: r() }))
    .sort((a, b) => a.sort - b.sort)
    .slice(0, places === null ? undefined : Math.max(1, places - 1))
  const llum = enceses(gent, places, altres.length)
  const [x, w, h, cols, files] = mig
  const centre = x + w / 2
  const pw = Math.min(17, (w / cols) * 0.62)
  const ph = Math.min(38, ((h - 22) / files) * 0.95)
  const [fa, fb] = [fw / 2, fh / 2]
  const quadrada = `M${String(-fa)} ${String(-fb)}H${String(fa)}V${String(fb)}H${String(-fa)}Z`
  const ambArc = `M${String(-fa)} ${String(fb)}V${String(-fb + fa)}A${String(fa)} ${String(fa)} 0 0 1 ${String(fa)} ${String(-fb + fa)}V${String(fb)}Z`

  return (
    <g
      transform={`translate(${String(ample / 2)} ${String(alt)}) scale(${String(k)}) translate(-195 0)`}
    >
      {viu ? (
        <g className="fum">
          {[0, 1, 2].map((i) => (
            <path
              key={i}
              d={rodona(x + w * 0.72 + 9 + i * 7, cim - 31 - i * 15, 6 + i * 3)}
              fill={C}
              opacity={0.85 - i * 0.22}
            />
          ))}
        </g>
      ) : null}
      {murs}
      <path
        d={`M${String(centre - pw)} 0V${String(-ph + pw)}A${String(pw)} ${String(pw)} 0 0 1 ${String(centre + pw)} ${String(-ph + pw)}V0Z`}
        fill={viu ? C : N}
        stroke={C}
        strokeWidth="3"
      />
      {altres.map((l, i) =>
        // Sense límit de places no hi ha cap finestra per omplir.
        i >= llum && places === null ? null : (
          <Peca key={i} x={l.x} y={l.y} ordre={i}>
            <path d={l.arc ? ambArc : quadrada} fill={i < llum ? C : N} />
            {i < llum && fw > 12 ? (
              <path
                d={`M0 ${String(-fb)}V${String(fb)}M${String(-fa)}-1H${String(fa)}`}
                stroke={V}
                strokeWidth="2"
              />
            ) : null}
          </Peca>
        ),
      )}
      <Peca x={centre} y={-h - w * 0.075} classe={jo ? 'teva' : ''}>
        <path d={rodona(0, 0, 13)} fill={jo ? C : N} />
        {jo ? <Estel k={1.2} tinta={V} /> : null}
      </Peca>
      {/* El terra arriba fins a sota del lloc i el preu. */}
      <path d="M-300-3C0-9 260 3 700-5V200H-300Z" fill={N} />
    </g>
  )
}
