/**
 * Què pot veure i fer el perfil. A un pendent la RLS li torna llistes buides: no se n'han de pintar
 * recomptes. `closed` demana un perfil carregat i no actiu; si falla, no es tanca res.
 */

export interface Access {
  readonly known: boolean
  readonly active: boolean
  readonly pending: boolean
  readonly closed: boolean
}

export function accessOf(profile: { readonly estat: string } | null | undefined): Access {
  if (profile == null) return { known: false, active: false, pending: false, closed: false }
  const active = profile.estat === 'actiu'
  return { known: true, active, pending: profile.estat === 'pendent', closed: !active }
}
