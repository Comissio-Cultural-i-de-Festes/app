/**
 * El títol de la idea que s'acaba de publicar, perquè la llista la pugui ensenyar. No va
 * per l'historial: tornar enrere no porta estat.
 */
let titol: string | null = null

export function marcaPublicada(nou: string): void {
  titol = nou.trim()
}

export function publicada(): string | null {
  return titol
}

export function oblidaPublicada(): void {
  titol = null
}
