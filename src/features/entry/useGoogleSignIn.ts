import { isStandalone } from '@/lib/platform'
import { supabase } from '@/lib/supabase'

import { rememberReturn } from './returnTo'
import { INVITE_PARAM } from './useInvite'

/**
 * Entrar amb Google, i l'únic que pot anar malament a iOS.
 *
 * L'enllaç màgic deixava gent penjada perquè s'obria des de Mail (una altra
 * app, sense manera de tornar a la icona de la pantalla d'inici), així que la
 * sessió aterrava a l'emmagatzematge de Safari i l'app instal·lada seguia
 * desconnectada.
 *
 * OAuth és una forma diferent. L'app mateixa navega cap a fora i el proveïdor
 * redirigeix de tornada al nostre propi origen, que està dins de l'àmbit del
 * manifest, i iOS torna una navegació dins de l'àmbit a l'app instal·lada en
 * lloc de deixar-la al full del navegador. El verificador PKCE es queda al
 * context que va iniciar el viatge, que és el mateix que rep el codi.
 *
 * Aquesta és la teoria, i en principi es compleix a tots els iOS des de la
 * 12.2, segons la documentació. Aquí no s'ha provat en un telèfon real, així
 * que hi ha el marcador de sota: si tornem a una app instal·lada sense sessió,
 * és que el viatge ha acabat en un altre lloc, i val la pena dir-ho en veu alta
 * en lloc de mostrar una pantalla que sembli que no ha passat res.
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
      // Sense skipBrowserRedirect i sense finestra emergent, a propòsit. supabase-js
      // fa un window.location.assign a la mateixa pestanya, i una finestra
      // emergent no s'obriria mai en una app iOS instal·lada de totes maneres.
      queryParams: { prompt: 'select_account' },
    },
  })

  if (error) {
    clearOAuthMark()
    return { error: error.message }
  }
  return { error: null }
}
