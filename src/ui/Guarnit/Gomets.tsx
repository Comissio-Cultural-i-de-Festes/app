import { Estel, Peca, Retall } from './dibuix'
import { C, midaDe, N, puntsDelDia, rodona, V } from './mides'
import { ALT, AMPLE, AREA } from './xifres'

const FORMES = [
  rodona(0, 0, 13),
  'M-11.5-11.5H11.5V11.5H-11.5Z',
  'M0-14L14 11H-14Z',
  'M0-16L4.3-5.5L15.2-4.9L6.9 2.3L9.4 13L0 7.2L-9.4 13L-6.9 2.3L-15.2-4.9L-4.3-5.5Z',
]
/** El número del dia, sencer, que s'omple amb la gent que ve. */
export function Gomets({
  ample,
  alt,
  gent,
  jo,
  dia,
  sobreFoto,
}: {
  readonly ample: number
  readonly alt: number
  readonly gent: number
  readonly jo: boolean
  readonly dia: string
  /** Amb foto, el número és de paper i s'hi enganxa a sobre. */
  readonly sobreFoto: boolean
}) {
  const xifres = [...dia].map(Number)
  const llarg = xifres.reduce((suma, x) => suma + (AMPLE[x] ?? 0), 0)
  const cos = Math.min((alt - 16) / ALT, (ample - 40) / llarg)
  if (cos < 90) return null
  const x0 = (ample - llarg * cos) / 2
  const y0 = (alt + ALT * cos) / 2
  const tram = midaDe(gent)
  const area = xifres.reduce((suma, x) => suma + (AREA[x] ?? 0), 0) * cos * cos
  const k = Math.min(1.05, Math.max(0.36, Math.sqrt((area * 0.6) / (tram * Math.PI)) / 14))
  const [meu, ...punts] = puntsDelDia(dia, Math.min(gent, tram - 1) + 1)
  const a = (p: readonly [number, number]) => ({ x: x0 + p[0] * cos, y: y0 - p[1] * cos })

  return (
    <>
      <text
        x={x0}
        y={y0}
        fontFamily="var(--ds-font-display)"
        fontWeight="700"
        fontSize={cos}
        fill={sobreFoto ? 'var(--paper)' : 'var(--ombra)'}
        data-numero
      >
        {dia}
      </text>
      {punts.map((p, i) => (
        <Peca key={i} {...a(p)} gir={((i * 37) % 60) - 30} k={k}>
          <Retall
            d={FORMES[(i * 5 + (i >> 2)) % 4] ?? ''}
            tinta={i % 2 === 0 || i % 7 === 3 ? V : N}
          />
        </Peca>
      ))}
      {jo && meu !== undefined ? (
        <Peca {...a(meu)} k={Math.max(k, 0.75)} classe="teva">
          <Retall d={rodona(0, 0, 17)} tinta={V} />
          <Estel k={1.2} tinta={C} />
        </Peca>
      ) : null}
    </>
  )
}
