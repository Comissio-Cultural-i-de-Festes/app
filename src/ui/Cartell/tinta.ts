/** La tinta depèn del tipus de pla. */
export type Tinta = 'vermell' | 'negre' | 'paper'

export function tintaDe(tipo: string): Tinta {
  if (tipo === 'casa_rural') return 'negre'
  if (tipo === 'actividad' || tipo === 'reunio') return 'paper'
  return 'vermell'
}
