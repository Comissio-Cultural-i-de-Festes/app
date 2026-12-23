import type { PointValue } from '@/features/junta/eventFormApi'

/**
 * Els botons de la pantalla de punts: les files `mena = 'motiu'` de `point_values`. Afegir un motiu
 * no demana tocar codi.
 */

export interface MotiveButton {
  readonly clau: string
  readonly punts: number
  /** Els dos primers van plens; la resta, amb vora. */
  readonly strong: boolean
  /** Amb un nombre senar, l'últim ocupa tota la fila. */
  readonly wide: boolean
}

export function doorMotives(values: readonly PointValue[] | undefined): readonly MotiveButton[] {
  if (values === undefined) return []

  // S'ordena el que torna `filter`, que és un array nou: la cau de React Query no es toca.
  const motius = values.filter((v) => v.mena === 'motiu').sort((a, b) => a.ordre - b.ordre)

  return motius.map((v, index) => ({
    clau: v.clau,
    punts: v.punts,
    strong: index < 2,
    wide: index === motius.length - 1 && motius.length % 2 === 1,
  }))
}
