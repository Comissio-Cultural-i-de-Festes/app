/** En una activitat de franc la pregunta és qui ve, i no es parla de diners. */

export interface PaidHeader {
  /** Si no hi ha res a cobrar. `precio_cents` és `not null default 0`. */
  readonly free: boolean
  readonly titleKey: string
  /** El número gran: qui ha pagat, o qui ve quan no hi ha res a pagar. */
  readonly n: number
  readonly subKey: string
  readonly subCount: number
  readonly noticeKey: string | null
}

export function paidHeader(
  priceCents: number,
  rows: readonly { readonly pagado: boolean }[],
): PaidHeader {
  if (priceCents > 0) {
    return {
      free: false,
      titleKey: 'junta.payments.whoPaid',
      n: rows.filter((r) => r.pagado).length,
      subKey: 'junta.payments.ofSignedUp',
      subCount: rows.length,
      noticeKey: 'junta.payments.bizum',
    }
  }

  return {
    free: true,
    titleKey: 'junta.payments.whoComes',
    n: rows.length,
    subKey: 'junta.payments.saidYes',
    subCount: rows.length,
    noticeKey: null,
  }
}
