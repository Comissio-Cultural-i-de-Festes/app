import {
  type CheckInStatus,
  type Fill,
  SCAN_PRESENTATION,
  type ScanPresentation,
  fillOf,
} from '@/design/states'
import { formatTime } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'

import { type CheckInResult, type DoorOutcome, presentationOf } from './api'

/**
 * Fora del component per poder-ho provar. No s'acusa de deure res sense saber el preu:
 * amb `priceCents` `null` la frase demana mirar si es paga. També ho fa servir
 * `ManualScreen`.
 */

export interface DetailPart {
  readonly key: string
  /** Sempre present, buit quan la frase no interpola res: `exactOptionalPropertyTypes`. */
  readonly params: Record<string, number>
}

export interface VerdictText {
  /** La frase gran sota el nom. */
  readonly headlineKey: string
  /** Què ha de fer qui té el telèfon, o null quan no hi ha res a fer. */
  readonly actionKey: string | null
  readonly actionParams?: Record<string, string>
  /** La línia de sota, en trossos, per unir amb « · ». */
  readonly detail: readonly DetailPart[]
}

/** Què se sap del preu, que són tres coses i no dues. */
type PriceCase = 'paid' | 'free' | 'unknown'

function priceCase(priceCents: number | null): PriceCase {
  if (priceCents === null) return 'unknown'
  return priceCents > 0 ? 'paid' : 'free'
}

/**
 * `ok_walkin_review` té tres còpies: de pagament, gratuïta i preu desconegut. La
 * tercera no afirma que es degui res, però demana mirar-ho.
 */
const WALKIN_REVIEW_COPY: Record<PriceCase, Omit<VerdictText, 'detail'>> = {
  paid: {
    headlineKey: 'scanner.okWalkinReview',
    actionKey: 'scanner.action.okWalkinReview',
  },
  free: {
    headlineKey: 'scanner.okWalkinReviewFree',
    actionKey: 'scanner.action.okWalkinReviewFree',
  },
  unknown: {
    headlineKey: 'scanner.okWalkinReviewUnknown',
    actionKey: 'scanner.action.okWalkinReviewUnknown',
  },
}

const PRICED_COPY: Partial<Record<CheckInStatus, Record<PriceCase, Omit<VerdictText, 'detail'>>>> =
  {
    ok_walkin_review: WALKIN_REVIEW_COPY,
  }

/**
 * La fan servir l'escàner i l'alta pel nom. Es tria per `result.status`, no per
 * `shown`: un escaneig en cua manlleva la presentació d'un altre estat.
 */
export function statusWords(
  shown: ScanPresentation,
  result: CheckInResult | null,
  priceCents: number | null,
): Omit<VerdictText, 'detail'> {
  if (result?.status === 'member_inactive' && result.estat === 'baixa') {
    return { headlineKey: 'scanner.memberLeft', actionKey: 'scanner.action.memberLeft' }
  }
  if (result?.status === 'ok' && owes(result, priceCents)) {
    return {
      headlineKey:
        shown.messageKey === 'scanner.okWaitlist' ? 'scanner.okWaitlistUnpaid' : 'scanner.okUnpaid',
      actionKey: shown.actionKey,
    }
  }
  const override = result === null ? undefined : PRICED_COPY[result.status]?.[priceCase(priceCents)]
  return override ?? { headlineKey: shown.messageKey, actionKey: shown.actionKey }
}

/** Amb preu conegut i sense pagar. */
export function owes(result: CheckInResult | null, priceCents: number | null): boolean {
  return result?.pagado === false && priceCase(priceCents) === 'paid'
}

/**
 * Qui era a la llista d'espera entra, però en ambre: el servidor diu «ok» igual
 * que a qui tenia plaça, i només el cens ho distingeix.
 */
export function shownOf(outcome: DoorOutcome, waitlisted: ReadonlySet<string>): ScanPresentation {
  const result = outcome.kind === 'sent' ? outcome.result : null
  if (result?.status === 'ok' && waitlisted.has(result.user_id ?? '')) {
    return {
      ...SCAN_PRESENTATION.ok_walkin_review,
      messageKey: 'scanner.okWaitlist',
      actionKey: null,
    }
  }
  return presentationOf(outcome)
}

export function verdictText(
  shown: ScanPresentation,
  result: CheckInResult | null,
  opts: {
    /** El fitxatge s'ha desfet: la targeta ha de deixar de dir que és dins. */
    readonly gone: boolean
    /** La nota del desfer, quan n'hi ha. */
    readonly undoNote: string | null
    /** Cèntims de l'esdeveniment, o null mentre no se sàpiga. */
    readonly priceCents: number | null
    readonly locale?: Locale
  },
): VerdictText {
  const words = statusWords(shown, result, opts.priceCents)

  // Distingeix qui torna a aixecar el mòbil de qui porta la captura d'un altre.
  const enteredAt =
    result?.status === 'already_checked_in' && result.checked_in_at !== undefined
      ? { hora: formatTime(new Date(result.checked_in_at), opts.locale ?? 'ca') }
      : undefined
  const action = enteredAt === undefined ? words.actionKey : 'scanner.action.enteredAt'

  return {
    ...(enteredAt === undefined ? {} : { actionParams: enteredAt }),
    headlineKey: opts.gone && opts.undoNote !== null ? opts.undoNote : words.headlineKey,
    actionKey: opts.gone ? null : (opts.undoNote ?? action),
    detail: result === null || opts.gone ? [] : detailOf(result, opts.priceCents),
  }
}

function detailOf(result: CheckInResult, priceCents: number | null): DetailPart[] {
  const parts: DetailPart[] = []

  if (result.points_awarded !== undefined && result.points_awarded > 0) {
    parts.push({ key: 'units.points', params: { count: result.points_awarded } })
  }
  // En un «ok» i en un no apuntat ja ho diu el titular.
  if (owes(result, priceCents) && result.status !== 'ok' && result.status !== 'ok_walkin_review') {
    parts.push({ key: 'door.notPaid', params: {} })
  }
  if (result.escola != null) {
    parts.push({ key: `escolaShort.${result.escola}`, params: {} })
  }

  return parts
}

/**
 * Una resposta tardana sense cap sí es diu a part. Les dues que no surten a cap
 * comptador (no desada, refusada) només es poden dir aquí.
 */
export function displacedWorthSaying(outcome: DoorOutcome): boolean {
  if (outcome.kind === 'unsaved') return true
  if (outcome.kind === 'failed') return outcome.refused === true
  return outcome.kind === 'sent'
}

const isFine = (outcome: DoorOutcome): boolean =>
  outcome.kind === 'sent' && SCAN_PRESENTATION[outcome.result.status].tone === 'success'

/** En llegir un altre QR, la línia només marxa si era un sí. */
export function keptOnRead(shown: DoorOutcome | null): DoorOutcome | null {
  return shown !== null && !isFine(shown) ? shown : null
}

/** Només hi ha una línia, i un sí no tapa una cosa per resoldre. */
export function keepDisplaced(shown: DoorOutcome | null, next: DoorOutcome): DoorOutcome {
  return shown !== null && isFine(next) && !isFine(shown) ? shown : next
}

/** Desat en aquest mòbil i de camí: no ha contestat ningú, i no cal tornar-hi. */
export function isSaved(outcome: DoorOutcome): boolean {
  return outcome.kind === 'queued' || (outcome.kind === 'failed' && outcome.refused !== true)
}

/** De quin color s'omple el veredicte. Un de desfet deixa de dir que algú és dins. */
export function verdictFill(
  outcome: DoorOutcome,
  gone: boolean,
  shown: ScanPresentation = presentationOf(outcome),
): Fill {
  if (gone) return 'quiet'
  return isSaved(outcome) ? 'saved' : fillOf(shown)
}
