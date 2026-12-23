/**
 * Des de la migració 44, `titulo` és null fins a la revelació i es pinta com «? ? ?», igual als
 * tres idiomes. Un títol en blanc compta com a null.
 */

export const HIDDEN_TITLE = '? ? ?'

export function eventTitle(titulo: string | null | undefined): string {
  return titulo === null || titulo === undefined || titulo.trim() === '' ? HIDDEN_TITLE : titulo
}

/** Mira l'entrada: un esdeveniment que de veritat es digui «? ? ?» sí que està revelat. */
export function titleIsHidden(titulo: string | null | undefined): boolean {
  return titulo === null || titulo === undefined || titulo.trim() === ''
}
