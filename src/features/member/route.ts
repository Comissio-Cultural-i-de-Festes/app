/** El camí del perfil d'un soci. Sense components al fitxer, que trencaria el refresc en calent. */
export const memberPath = (userId: string) => `/soci/${userId}`

/** D'on ve l'enllaç, per a la fletxa i la seva etiqueta. */
export interface MemberFrom {
  readonly from?: string
  readonly fromLabel?: string
}

/** Només s'accepten camins d'aquesta app, ni `https://` ni `//`. */
export function readFrom(state: unknown): MemberFrom {
  if (typeof state !== 'object' || state === null) return {}
  const { from, fromLabel } = state as Record<string, unknown>

  const out: { from?: string; fromLabel?: string } = {}
  if (typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')) out.from = from
  if (typeof fromLabel === 'string' && fromLabel !== '') out.fromLabel = fromLabel
  return out
}
