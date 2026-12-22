import { queryOptions } from '@tanstack/react-query'

import { rpc } from '@/lib/supabase'

/**
 * Ha de funcionar sense senyal: es desa a localStorage, amb l'id del soci, i s'esborra
 * en tancar sessió.
 */

const KEY_PREFIX = 'comi.qr.'

export const qrKeys = {
  mine: (userId: string) => ['qr', userId] as const,
}

function cacheKey(userId: string): string {
  return `${KEY_PREFIX}${userId}`
}

export function readCachedToken(userId: string): string | null {
  try {
    return localStorage.getItem(cacheKey(userId))
  } catch {
    // Mode privat, o emmagatzematge bloquejat. No és motiu per fallar: només vol
    // dir que el QR necessita connexió aquesta vegada.
    return null
  }
}

function writeCachedToken(userId: string, token: string): void {
  try {
    localStorage.setItem(cacheKey(userId), token)
  } catch {
    /* res a fer: la pantalla funciona igualment, només que no funcionarà fora de línia */
  }
}

/**
 * S'incrementa en tancar sessió, perquè un `my_qr` en vol no desi el passi de qui ha
 * sortit.
 */
let generation = 0

/**
 * Es crida en tancar sessió. Un mòbil compartit no ha de guardar el passi
 * d'una altra persona.
 */
/** Si en aquest mòbil hi ha entrat algú més sense tancar la sessió. */
export function hasTokenOfOther(userId: string): boolean {
  try {
    return Object.keys(localStorage).some(
      (key) => key.startsWith(KEY_PREFIX) && key !== KEY_PREFIX + userId,
    )
  } catch {
    return true
  }
}

export function forgetCachedTokens(): void {
  generation += 1
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(KEY_PREFIX)) localStorage.removeItem(key)
    }
  } catch {
    /* res a fer */
  }
}

/** Si hi ha token desat no llança mai error. */
export async function fetchQrToken(userId: string): Promise<string> {
  const cached = readCachedToken(userId)
  const asked = generation

  const { data, error } = await rpc<string>('my_qr')
  if (error !== null || data === null) {
    if (cached !== null) return cached
    throw error ?? new Error('no token')
  }

  if (asked === generation) writeCachedToken(userId, data)
  return data
}

/** La mateixa consulta per a la pantalla i la precàrrega. */
export function qrQuery(userId: string) {
  return queryOptions({
    queryKey: qrKeys.mine(userId),
    queryFn: () => fetchQrToken(userId),
    // El token no canvia tret que algú el rote, i aquesta pantalla s'obre
    // exactament als llocs amb pitjor senyal.
    staleTime: 24 * 60 * 60 * 1000,
    retry: 1,
  })
}
