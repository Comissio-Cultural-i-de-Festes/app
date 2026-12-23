import type { PointValue } from '@/features/junta/eventFormApi'

/**
 * Punts per portar gent en cotxe (`trajo_gente`, migració 71). `null` mentre no arriba l'escala o
 * si falla: el text es mostra sense número.
 */
export function rideReward(values: readonly PointValue[] | undefined): number | null {
  return values?.find((v) => v.mena === 'motiu' && v.clau === 'trajo_gente')?.punts ?? null
}
