import { IN_PROGRESS_MS } from '@/lib/eventEnd'

/**
 * Un pla és al cartell fins que s'acaba (`endOfEvent`), igual que a la fitxa; la junta
 * té la seva pròpia regla. Les dates van entre cometes per l'`or` de PostgREST.
 */

function araDe(horizon: string): string {
  return new Date(Date.parse(horizon) + IN_PROGRESS_MS).toISOString()
}

/** Encara no s'ha acabat: sense final i començat dins de les sis hores, o amb un final que no ha arribat. */
export function alCartell(horizon: string): string {
  return `and(ends_at.is.null,starts_at.gte."${horizon}"),ends_at.gte."${araDe(horizon)}"`
}

/** El contrari exacte de `alCartell`: cap esdeveniment no surt a tots dos llocs ni s'escapa de tots dos. */
export function jaHiVamSer(horizon: string): string {
  return `and(ends_at.is.null,starts_at.lt."${horizon}"),ends_at.lt."${araDe(horizon)}"`
}
