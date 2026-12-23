/**
 * El color d'un import del llibre major. Fora del `.tsx` per poder-ho provar sense trencar el fast
 * refresh.
 */

/** La fila apilada del llibre major i dels avisos: data, cos i xifra, alineats a dalt. */
export const LEDGER_ROW = 'flex items-start gap-4 border-b border-surface-4 py-[15px]'

/**
 * Ambre quan resta: el vermell és el color de l'associació i no pot voler dir «malament»
 * (`states.test.ts`). El zero és com una suma.
 */
export function puntsColor(punts: number): string {
  return punts < 0 ? 'text-[var(--ds-warning)]' : 'text-success'
}
