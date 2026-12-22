import { supabase } from './supabase'

/**
 * Si el testimoni que s'enviarà és d'aquesta persona.
 *
 * L'amo de la cua el diu `App` quan li arriba l'avís d'un canvi de sessió. Un
 * altre avís, el d'entre pestanyes, es pot perdre, i llavors la fila d'algú
 * sortiria amb el testimoni d'algú altre.
 */
export async function isSessionOf(owner: string | undefined): Promise<boolean> {
  const { data } = await supabase.auth.getSession()
  if (data.session === null) return false
  return owner === undefined || data.session.user.id === owner
}
