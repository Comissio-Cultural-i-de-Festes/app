/** El que ha passat a la pantalla d'on es ve. El diu la portada de la junta, un sol cop. */

export interface Dit {
  readonly text: string
  /** On es veu el que s'acaba de fer. */
  readonly to?: string
}

let pendent: Dit | null = null

export function diuEnTornar(dit: Dit): void {
  pendent = dit
}

export function queHaPassat(): Dit | null {
  return pendent
}

export function jaEsDit(): void {
  pendent = null
}
