import type { Escola } from '@/lib/model'
import { unwrapMaybe } from '@/lib/db'
import { supabase } from '@/lib/supabase'

export interface MyProfile {
  readonly id: string
  readonly nombre: string
  readonly avatar_url: string | null
  readonly escola: Escola | null
  readonly grau: string | null
  readonly curs: number | null
  /** Sense @, o null. Públic per a tot soci actiu, a posta. */
  readonly instagram: string | null
  /** Ve de fora de les escoles: ha acabat el primer cop sense triar-ne cap. Sempre amb `escola` a null. */
  readonly extern: boolean
  readonly hide_from_ranking: boolean
  readonly created_at: string
  readonly estat: 'pendent' | 'actiu' | 'baixa'
  readonly role: 'member' | 'admin' | 'owner'
}

/** `of` i no `me`: també llegeix la fila d'altres persones. */
export const profileKeys = {
  of: (id: string) => ['profile', id] as const,
}

/**
 * Una sola llista de columnes per a les quatre pantalles, que comparteixen
 * `profileKeys.of(id)`. Partir-la no amagaria res: el grant és de tota la taula.
 */
export async function fetchProfile(id: string): Promise<MyProfile | null> {
  return unwrapMaybe<MyProfile>(
    supabase
      .from('profiles')
      .select(
        'id, nombre, avatar_url, escola, grau, curs, instagram, extern, hide_from_ranking, created_at, estat, role',
      )
      .eq('id', id)
      .maybeSingle(),
  )
}

/** Només el primer mot del nom de Google. */
export function firstName(nombre: string): string {
  return nombre.trim().split(/\s+/)[0] ?? nombre
}
