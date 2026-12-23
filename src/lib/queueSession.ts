import { supabase } from './supabase'

/**
 * Si el testimoni que s'enviarà és d'aquesta persona: l'avís de canvi de sessió entre pestanyes es
 * pot perdre.
 */
export async function isSessionOf(owner: string | undefined): Promise<boolean> {
  const { data } = await supabase.auth.getSession()
  if (data.session === null) return false
  return owner === undefined || data.session.user.id === owner
}
