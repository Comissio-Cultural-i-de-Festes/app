/**
 * Què sobra d'una carpeta de Storage. Només s'esborra el que és més vell que el que es guarda,
 * perquè dues pujades alhora no es trepitgin. Si no es guarda res, se'n va tota la carpeta.
 */

export interface Listed {
  readonly name: string
  /** `null` vol dir subcarpeta: la llista de Storage les dona barrejades. */
  readonly id: string | null
  readonly created_at?: string | null
}

export function staleIn(folder: string, listed: readonly Listed[], keep: string | null): string[] {
  const files = listed.filter((entry) => entry.id !== null)
  const kept = files.find((entry) => `${folder}/${entry.name}` === keep)
  if (kept === undefined) return files.map((entry) => `${folder}/${entry.name}`)

  // Sense data no se sap què és més vell, i el que no se sap no s'esborra.
  const keptAt = Date.parse(kept.created_at ?? '')
  return files
    .filter((entry) => Date.parse(entry.created_at ?? '') < keptAt)
    .map((entry) => `${folder}/${entry.name}`)
}
