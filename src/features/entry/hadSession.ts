/**
 * Si en aquest mòbil algú ja ha entrat. Sense sessió, a qui torna se li demana
 * que torni a entrar i no se li diu que ve sense invitació. Només és un sí o no,
 * i tancar la sessió no l'esborra.
 */
const KEY = 'comi.had.session'

export function rememberSession(): void {
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    // Emmagatzematge blocat: la porta surt com per a algú nou.
  }
}

export function hadSession(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}
