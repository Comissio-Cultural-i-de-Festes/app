/**
 * Guarda el codi d'invitació abans de bescanviar-lo, perquè navegar o una mala cobertura no el
 * perdin. `sessionStorage`: només val per a la pestanya on ha arribat l'enllaç.
 */

import { INVITE_PARAM } from './useInvite'

const KEY = 'comi.invite.pending'

export function rememberInvite(code: string): void {
  try {
    sessionStorage.setItem(KEY, code)
  } catch {
    // Emmagatzematge bloquejat: queda l'adreça, com abans.
  }
}

export function pendingInvite(): string | null {
  try {
    return sessionStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function forgetInvite(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}

/** Esborra també el `?codi=` de l'adreça, o el compte següent d'aquesta pestanya se'l quedaria. */
export function discardInvite(): void {
  forgetInvite()
  const url = new URL(window.location.href)
  if (!url.searchParams.has(INVITE_PARAM)) return
  url.searchParams.delete(INVITE_PARAM)
  window.history.replaceState(window.history.state, '', url.toString())
}
