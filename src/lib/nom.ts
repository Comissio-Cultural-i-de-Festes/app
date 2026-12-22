/** Per buscar noms sense majúscules ni accents. */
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
