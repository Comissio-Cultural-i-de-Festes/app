import { queryOptions } from '@tanstack/react-query'

import { rpc } from '@/lib/supabase'

/**
 * La credencial de fitxatge, i l'única cosa d'aquesta app que ha de funcionar
 * sense cap senyal.
 *
 * Una cua a la porta d'un soterrani, una masia als Pirineus, cent mòbils en
 * una sola antena: l'especificació diu explícitament que el mòbil del soci no
 * ha de necessitar connexió, i que un sol aparell (l'escàner) carrega amb
 * aquesta feina per a tothom. Per això el token es demana una vegada i es
 * guarda.
 *
 * Es guarda a localStorage i no a la memòria cau de la consulta: la memòria de
 * React Query viu a la pestanya i mor amb ella, i la persona que obre l'app a
 * la porta acaba de recuperar el mòbil de la butxaca de l'abric.
 *
 * És una credencial al portador, així que se'n deriven dues regles. Es guarda
 * amb l'id del propi soci, perquè una PWA instal·lada és un sol perfil del
 * navegador que dues persones poden compartir; i s'esborra en tancar sessió,
 * que és l'únic moment en què un aparell deixa de ser teu.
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
 * S'incrementa en tancar sessió, i es comprova abans d'escriure un token.
 *
 * La precàrrega en iniciar sessió fa que un `my_qr` pugui estar en vol quan
 * algú tanca sessió, i amb un sol senyal pot estar en vol molt de temps. La
 * seva resposta arribaria després de l'esborrat i tornaria el passi de porta
 * de l'anterior persona a un mòbil que ara és d'una altra. Un token es guarda
 * només si ningú no ha tancat sessió des que es va demanar.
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

/**
 * El token: del servidor quan n'hi ha, i de la butxaca quan no n'hi ha.
 *
 * Mai no llença error si ja existeix un token desat: a la porta, un token
 * caducat però vàlid val infinitament més que un missatge d'error correcte.
 * Els tokens només canvien quan algú en rota un de manera deliberada.
 */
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

/**
 * La consulta del QR, la mateixa per a la pantalla i per a la precàrrega.
 *
 * Compartida perquè la precàrrega deixi a la cau exactament el que la pantalla
 * espera trobar-hi: amb una clau o un `staleTime` diferents, obrir el QR
 * després de precarregar-lo tornaria a demanar-lo.
 */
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
