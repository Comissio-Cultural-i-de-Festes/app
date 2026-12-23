/**
 * La finestra del curs no té final (`global` amb `ends_at: null`), o sigui que dos avisos separats
 * un any es pintarien iguals: a partir d'un any la data porta l'any.
 */

/** `ara` s'injecta perquè la prova el pugui fixar. */
export function volAny(quan: string, ara: Date): boolean {
  const faUnAny = new Date(ara.getTime())
  faUnAny.setFullYear(faUnAny.getFullYear() - 1)
  return new Date(quan).getTime() <= faUnAny.getTime()
}
