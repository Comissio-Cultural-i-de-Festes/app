import { isStandalone } from '@/lib/platform'
import { supabase } from '@/lib/supabase'

import { rememberReturn } from './returnTo'
import { INVITE_PARAM } from './useInvite'

/**
 * A iOS l’enllaç màgic obria Safari; OAuth torna a l’app instal·lada. Si es torna sense
 * sessió, el marcador de sota ho detecta.
 */

const STARTED_KEY = 'comi.oauth.startedAt'
/** Prou llarg perquè algú pugui escriure de debò una contrasenya de Google. */
const STRANDED_AFTER_MS = 15 * 60 * 1000

function mark(now = Date.now()): void {
  try {
    localStorage.setItem(STARTED_KEY, String(now))
  } catch {
    // Emmagatzematge bloquejat. Perdem la detecció, no l'inici de sessió.
  }
}

function readMark(): number {
  try {
    return Number(localStorage.getItem(STARTED_KEY) ?? 0)
  } catch {
    return 0
  }
}

export function clearOAuthMark(): void {
  try {
    localStorage.removeItem(STARTED_KEY)
  } catch {
    /* ignore */
  }
}

/**
 * Cert quan el viatge d'anada i tornada va començar aquí i mai no va tornar
 * amb una sessió. Només té sentit en una app instal·lada: en una pestanya del
 * navegador, una persona que simplement s'ha cansat es veu igual, i dir-li que
 * alguna cosa ha anat malament seria mentir.
 */
export function looksStranded(now = Date.now()): boolean {
  if (!isStandalone()) return false
  const startedAt = readMark()
  if (!Number.isFinite(startedAt) || startedAt === 0) return false
  return now - startedAt < STRANDED_AFTER_MS
}

export interface GoogleSignInResult {
  error: string | null
}

export async function signInWithGoogle(inviteCode: string | null): Promise<GoogleSignInResult> {
  // Porta el codi fins al final perquè es pugui canviar quan hi hagi sessió,
  // exactament com ho feia el camí del correu.
  const redirect = new URL(window.location.origin)
  if (inviteCode !== null) redirect.searchParams.set(INVITE_PARAM, inviteCode)

  mark()
  rememberReturn(window.location.pathname)

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: redirect.toString(),
      // `assign` a la mateixa pestanya: en una app iOS instal·lada no s'obren finestres
      // emergents.
      queryParams: { prompt: 'select_account' },
    },
  })

  if (error) {
    clearOAuthMark()
    return { error: error.message }
  }
  return { error: null }
}
