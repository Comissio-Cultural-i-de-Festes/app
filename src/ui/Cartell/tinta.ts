/**
 * De quina tinta s'imprimeix cada pla.
 *
 * PEL TIPUS I NO A SORT NI PER TORN. Una festa és vermella, una casa rural negra
 * i una activitat o una reunió, vermell sobre paper: qui mira la paret aprèn quin
 * color és quina mena de pla sense que ningú li ho digui. I el cartell petit, la
 * fitxa i el resguard surten de la mateixa tinta sense haver-s'ho de passar.
 */
export type Tinta = 'vermell' | 'negre' | 'paper'

export function tintaDe(tipo: string): Tinta {
  if (tipo === 'casa_rural') return 'negre'
  if (tipo === 'actividad' || tipo === 'reunio') return 'paper'
  return 'vermell'
}
