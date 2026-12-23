import type { Escola } from '@/lib/model'

/**
 * L'escola, «De fora» (`extern`, migració 96) o res, com a clau. `extern` és opcional perquè les
 * funcions SQL (`ranking_period`, `check_in`) no el tornen.
 */
export function escolaKey(p: {
  readonly escola: Escola | null
  readonly extern?: boolean
}): `escolaShort.${Escola}` | 'extern' | null {
  if (p.escola !== null) return `escolaShort.${p.escola}`
  return p.extern === true ? 'extern' : null
}

/** `escolaKey` ja traduïda, per a les línies que la posen en un `memberSubtitle`. */
export function escolaLabel(
  p: Parameters<typeof escolaKey>[0],
  t: (key: NonNullable<ReturnType<typeof escolaKey>>) => string,
): string | null {
  const key = escolaKey(p)
  return key === null ? null : t(key)
}
