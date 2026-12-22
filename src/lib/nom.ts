/**
 * Per buscar un nom: sense majúscules i sense accents.
 *
 * Amb el mòbil a la mà, «Joan» es busca com «joan» i «Martí» com «marti». Una
 * cerca que demanés l'accent exacte faria dir «no hi és» d'algú que hi és.
 */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('ca')
}

/** Hi són totes les paraules, en l'ordre que sigui: els cognoms primer també val. */
export function matchesName(name: string, query: string): boolean {
  const folded = fold(name)
  return fold(query)
    .split(/\s+/)
    .every((word) => folded.includes(word))
}

export function byName(a: string, b: string): number {
  return a.localeCompare(b, 'ca')
}
