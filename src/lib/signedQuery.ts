import { type Query, type QueryClient, type QueryKey } from '@tanstack/react-query'

/**
 * Cada signatura és una URL nova i es torna a baixar: per això la clau és `signedKey` i
 * `invalidateData` la salta. `staleTime` 50 min i `gcTime` 1 h, per a signatures d'1 h.
 */

const MINUTE = 60_000

/** Quant viu una URL signada. Una hora: més del que ningú mira una pantalla. */
export const SIGNED_TTL_SECONDS = 3600

const SIGNED = 'signed'

export function signedKey(bucket: string, ...paths: readonly string[]) {
  return [SIGNED, bucket, ...paths] as const
}

export function isSignedKey(key: QueryKey): boolean {
  return key[0] === SIGNED
}

/**
 * Les signades no es refresquen, ni les que han tornat `null`; per a això hi ha
 * `invalidateAccess`.
 */
export function revalidates(query: Query): boolean {
  return !isSignedKey(query.queryKey)
}

/** Ho invalida tot menys les URL signades. */
export function invalidateData(client: QueryClient, now = true): Promise<void> {
  // `predicate`, i no una llista de claus a excloure: la regla és la de
  // `revalidates`, la mateixa per a la tornada a l'app i per a qualsevol
  // mutació que ho vulgui refrescar tot.
  return client.invalidateQueries({
    predicate: revalidates,
    refetchType: now ? 'active' : 'none',
  })
}

/**
 * Quan canvia l'accés, també es tornen a demanar les signatures que van tornar `null`.
 */
export function invalidateAccess(client: QueryClient): Promise<void> {
  return client.invalidateQueries({
    predicate: (query) =>
      revalidates(query) || (isSignedKey(query.queryKey) && query.state.data == null),
  })
}

/**
 * Oblida la URL d'objectes que ja no hi són. `removeQueries` i no
 * `invalidateQueries`: invalidar-la la tornaria a signar, i l'objecte ja no hi
 * és.
 */
export function forgetSigned(client: QueryClient, bucket: string, paths: readonly string[]): void {
  for (const path of paths) client.removeQueries({ queryKey: signedKey(bucket, path), exact: true })
}

export function withSignedDefaults(client: QueryClient): QueryClient {
  client.setQueryDefaults([SIGNED], {
    staleTime: 50 * MINUTE,
    gcTime: SIGNED_TTL_SECONDS * 1000,
    // Els reintents els fa el lot (`storage.ts`), tots junts. Amb `retry:
    // false` la regla `isPermanent` de `queryClient.ts` ja no s'hi aplica: qui
    // decideix què val la pena reintentar és `worthRetrying`, allà.
    retry: false,
  })
  return client
}
