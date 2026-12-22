import { type CheckInStatus, SCAN_PRESENTATION, type ScanPresentation } from '@/design/states'
import { DbError, unwrapAs } from '@/lib/db'
import type { Escola } from '@/lib/model'
import {
  type Held,
  type QueuedScan,
  NotSaved,
  bumpTries,
  canSendScan,
  dequeue,
  enqueue,
  pending,
  setHeld,
} from '@/lib/queue'
import { supabase } from '@/lib/supabase'

/**
 * Tot passa per `check_in`, idempotent sobre `client_request_id` (índex únic parcial):
 * per això reenviar la cua és segur.
 */

export interface CheckInResult {
  readonly status: CheckInStatus
  readonly replayed?: boolean
  readonly user_id?: string
  readonly nombre?: string
  readonly escola?: Escola | null
  readonly curs?: number | null
  readonly pagado?: boolean
  readonly was_registered?: boolean
  readonly points_awarded?: number
  readonly checked_in_at?: string
  /** Només amb `member_inactive`: per què no està actiu. */
  readonly estat?: string
}

export interface RosterRow {
  readonly user_id: string
  readonly nombre: string
  readonly escola: Escola | null
  readonly curs: number | null
  readonly estado: string | null
  readonly pagado: boolean | null
  readonly checked_in: boolean
}

export const doorKeys = {
  roster: (eventId: string) => ['door', 'roster', eventId] as const,
  pointValues: () => ['junta', 'pointValues'] as const,
}

export interface ScanRequest {
  readonly clientRequestId: string
  readonly eventId: string
  readonly qrToken: string | null
  readonly userId: string | null
}

/**
 * 8 s: aguanta paquets perduts sense fer esperar la cua. L'escaneig ja és desat. Un
 * fitxatge abandonat pot arribar després d'un «Desfés»; evitar-ho demana una migració.
 */
export const DOOR_TIMEOUT_MS = 8_000

/** Va sortir, o estava a punt de sortir, i no va tornar res a temps.
 *  No se sap si ha arribat. */
export class DoorTimeout extends Error {
  constructor() {
    super('the door did not get an answer in time')
    this.name = 'DoorTimeout'
  }
}

/**
 * L'abort no atura l'espera del refresc del token que supabase-js fa abans del fetch;
 * per això el termini és també una cursa.
 */
export async function withDeadline<T>(call: (signal: AbortSignal) => PromiseLike<T>): Promise<T> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      // Rebutjat abans de l'abort, així que el termini és el que decideix la cursa:
      // una crida avortada pot tornar resolta, amb un error que sembla qualsevol
      // altra fallada de xarxa.
      reject(new DoorTimeout())
      controller.abort()
    }, DOOR_TIMEOUT_MS)
  })

  try {
    return await Promise.race([call(controller.signal), deadline])
  } finally {
    clearTimeout(timer)
  }
}

export async function checkIn(request: ScanRequest): Promise<CheckInResult> {
  const { data, error } = await withDeadline((signal) =>
    supabase
      .rpc('check_in', {
        p_event_id: request.eventId,
        p_client_request_id: request.clientRequestId,
        ...(request.qrToken === null ? {} : { p_qr_token: request.qrToken }),
        ...(request.userId === null ? {} : { p_user_id: request.userId }),
      })
      .abortSignal(signal),
  )
  if (error) throw new DbError(error)
  return data as unknown as CheckInResult
}

/**
 * A qui no és admin li torna zero files, no un error: una llista buida no vol dir que
 * no vingui ningú.
 */
export async function fetchRoster(eventId: string): Promise<RosterRow[]> {
  // Columna per columna: la funció torna també el resum del QR de cadascú, que aquí no
  // serveix de res i és més de la meitat del que es baixa cada trenta segons.
  return unwrapAs<RosterRow[]>(
    supabase
      .rpc('checkin_roster', { p_event_id: eventId })
      .select('user_id, nombre, escola, curs, estado, pagado, checked_in'),
  )
}

/**
 * No és `isPermanent`: aquí 42501 vol dir sessió caducada o rol retirat, i l'escaneig
 * s'ha de conservar. Només les classes 22 i 23 són culpa de la petició.
 */
export function refusesTheScan(cause: unknown): cause is DbError {
  return cause instanceof DbError && /^(?:22|23)/.test(cause.code)
}

/**
 * La cua s'escriu primer i s'esborra en tenir resposta. Si no es pot escriure s'envia
 * igual, i si tampoc arriba és `NotSaved`: ningú el reenviarà.
 */
export async function scan(request: ScanRequest): Promise<CheckInResult> {
  const queued: QueuedScan = {
    clientRequestId: request.clientRequestId,
    eventId: request.eventId,
    qrToken: request.qrToken,
    userId: request.userId,
    at: Date.now(),
    tries: 0,
  }
  const id = request.clientRequestId
  asking.set(id, null)
  try {
    return await scanOnce(request, queued)
  } catch (cause) {
    // Un buidatge pot tenir la resposta abans que aquesta crida venci, i llavors la
    // targeta encara no hi era per sentir-la.
    const answer = asking.get(id) ?? null
    if (answer === null) throw cause
    if ('refused' in answer) throw answer.cause
    return answer.result
  } finally {
    asking.delete(id)
  }
}

/** Els que esperen resposta, amb la que els hagi donat un buidatge mentrestant. */
const asking = new Map<string, Answer | null>()

type Answer =
  { readonly result: CheckInResult } | { readonly refused: true; readonly cause: DbError }

async function scanOnce(request: ScanRequest, queued: QueuedScan): Promise<CheckInResult> {
  const saved = await enqueue(queued)

  try {
    const result = await checkIn(request)
    if (saved) await dequeue(request.clientRequestId)
    return result
  } catch (cause) {
    // El servidor ha dit que no i ho tornarà a dir. La targeta ho diu ara, i una
    // còpia deixada enrere només s'enviaria per sentir-ho una segona vegada i,
    // al capdavant de la cua, aturaria tots els escaneigs que hi ha darrere.
    if (refusesTheScan(cause)) {
      if (saved) await dequeue(request.clientRequestId)
      throw cause
    }
    if (!saved) throw new NotSaved(cause)
    // Deixat a la cua a propòsit. La persona que tens davant entra de totes dues
    // maneres; la fila es posa al dia quan arribi el senyal.
    await bumpTries(queued)
    throw cause
  }
}

/**
 * `queued` no és una fallada: la persona entra i la fila arriba tard. Cada resultat
 * porta la seva petició per poder desfer-lo.
 */
export type DoorOutcome =
  | { readonly kind: 'sent'; readonly request: ScanRequest; readonly result: CheckInResult }
  | {
      readonly kind: 'queued'
      readonly request: ScanRequest
      /**
       * Es va enviar i mai no va tenir resposta, en lloc de no enviar-se mai. Es
       * dibuixa igual, perquè per a la persona de la porta és el mateix; es desfà
       * diferent, perquè la fila pot existir.
       */
      readonly unanswered?: true
    }
  | {
      readonly kind: 'failed'
      readonly request: ScanRequest
      /**
       * El servidor ha respost, i la resposta ha estat no per sempre. No va
       * quedar res a la cua, així que la targeta no ha de dir que s'enviarà sola.
       */
      readonly refused?: true
    }
  /**
   * Ni al servidor ni al mòbil. No és `queued`, per molt que hi sembli des de la
   * porta: ningú no l'enviarà mai, així que algú l'ha d'enviar a mà.
   */
  | { readonly kind: 'unsaved'; readonly request: ScanRequest }

/**
 * Un termini vençut també compta com a cua encara que `navigator.onLine` digui que sí.
 */
export function outcomeFromFailure(request: ScanRequest, cause: unknown): DoorOutcome {
  if (cause instanceof NotSaved) return { kind: 'unsaved', request }
  if (refusesTheScan(cause)) return { kind: 'failed', request, refused: true }
  if (cause instanceof DoorTimeout) return { kind: 'queued', request, unanswered: true }
  return navigator.onLine ? { kind: 'failed', request } : { kind: 'queued', request }
}

/**
 * El resultat en què es converteix un de la cua quan el buidatge ja té una
 * resposta per a ell, o el mateix resultat quan és sobre un altre escaneig.
 */
export function settleOutcome(outcome: DoorOutcome, answer: Settled): DoorOutcome {
  // Un tall amb la xarxa aixecada és `failed`, i també és a la cua.
  const waiting =
    outcome.kind === 'queued' || (outcome.kind === 'failed' && outcome.refused !== true)
  if (!waiting || outcome.request.clientRequestId !== answer.clientRequestId) return outcome
  if ('refused' in answer) return { kind: 'failed', request: outcome.request, refused: true }
  return { kind: 'sent', request: outcome.request, result: answer.result }
}

/** Desfer depèn d'on és la fila: a la cua, al servidor o potser a tots dos. */
export type UndoTarget =
  /** Va arribar. Hi ha una fila, i la RPC auditada és l'única manera de moure-la. */
  | { readonly kind: 'row'; readonly eventId: string; readonly userId: string }
  /** Mai no va sortir. Treure l'entrada de la cua és tot. */
  | { readonly kind: 'queued'; readonly clientRequestId: string }
  /**
   * Enviat sense resposta: és a la cua i potser al servidor (el buidatge també el pot
   * haver enviat). Es treu de tots dos, en aquest ordre.
   */
  | {
      readonly kind: 'unsure'
      readonly clientRequestId: string
      readonly eventId: string
      readonly userId: string
    }

/** Els tres que van deixar entrar algú, que són els tres que hi ha per desfer. */
const UNDOABLE: ReadonlySet<CheckInStatus> = new Set<CheckInStatus>([
  'ok',
  'ok_walkin',
  'ok_walkin_review',
])

/**
 * `already_checked_in` no es desfà: aquell escaneig no va canviar res i esborraria un
 * fitxatge anterior.
 */
export function undoTargetOf(outcome: DoorOutcome): UndoTarget | null {
  const { request } = outcome

  // No s'ha escrit res, i fins on se sap, no ha arribat res.
  if (outcome.kind === 'unsaved') return null
  if (outcome.kind === 'failed' && outcome.refused === true) return null

  if (outcome.kind === 'sent') {
    const { status, user_id } = outcome.result
    if (!UNDOABLE.has(status) || user_id === undefined) return null
    return { kind: 'row', eventId: request.eventId, userId: user_id }
  }

  // Un QR en cua no té nom. Si ha sortit sense resposta pot ser al servidor, i treure'l
  // de la cua mentiria: no s'ofereix «Desfés».
  const neverLeft = outcome.kind === 'queued' && outcome.unanswered !== true
  if (!neverLeft && request.userId === null) return null
  if (neverLeft || request.userId === null) {
    return { kind: 'queued', clientRequestId: request.clientRequestId }
  }

  return {
    kind: 'unsure',
    clientRequestId: request.clientRequestId,
    eventId: request.eventId,
    userId: request.userId,
  }
}

/**
 * L'entrada ja no és a la cua, o un reintent l'ha pogut fer arribar, i sense nom
 * no hi ha a qui treure del servidor.
 */
export class MaybeSent extends Error {
  constructor() {
    super('the scan may have reached the server')
    this.name = 'MaybeSent'
  }
}

/**
 * `undone`: s'ha desfet al servidor un escaneig que es donava per no enviat.
 * `nothing`: el buidatge ha portat una resposta que no deixava res per desfer.
 * Sense valor, ha passat el que deia l'objectiu.
 */
export type Undone = 'undone' | 'nothing' | undefined

export async function undo(target: UndoTarget): Promise<Undone> {
  if (target.kind === 'row') {
    await undoRow(target.eventId, target.userId, false)
    return
  }
  const id = target.clientRequestId
  // Perquè un buidatge que ja ha llegit la cua no l'enviï després d'això.
  dropped.add(id)
  // Un de dubtós es demana al servidor igualment; un que es donava per no
  // enviat necessita saber com acaba.
  const wire = target.kind === 'queued' && onTheWire?.id === id ? onTheWire : null
  const answer = wire === null ? null : await wire.answer
  // Primer fora de la cua: al revés, el buidatge la podria recollir després d'haver
  // demanat desfer-la.
  const row = (await pending()).find((item) => item.clientRequestId === id)
  await dequeue(id)

  if (target.kind === 'unsure') {
    await undoRow(target.eventId, target.userId, true)
    return
  }
  if (wire !== null && answer !== null) {
    if ('refused' in answer) return 'nothing'
    const { status, user_id } = answer.result
    if (!UNDOABLE.has(status) || user_id === undefined) return 'nothing'
    await undoRow(wire.eventId, user_id, false)
    return 'undone'
  }
  if (row === undefined) throw new MaybeSent()
  // El primer intent és el de `scan()` sense xarxa. A partir del segon, un
  // buidatge l'ha enviat amb xarxa i pot haver arribat.
  if (row.tries > 1) {
    if (row.userId === null) throw new MaybeSent()
    await undoRow(row.eventId, row.userId, true)
    return 'undone'
  }
  return
}

async function undoRow(eventId: string, userId: string, mayBeMissing: boolean): Promise<void> {
  // Sota el mateix termini que el fitxatge: un refresc de token que no torna mai
  // deixaria el botó en «desfent» per sempre.
  const { error } = await withDeadline((signal) =>
    supabase
      .rpc('admin_undo_checkin', { p_event_id: eventId, p_user_id: userId })
      .abortSignal(signal),
  )
  if (error === null) return
  // P0002: no s'havia fitxat ningú, que és el que s'esperava d'un dubtós. Una petició
  // vençuda encara pot arribar després (vegeu `DOOR_TIMEOUT_MS`).
  if (mayBeMissing && error.code === 'P0002') return
  throw new DbError(error)
}

export interface FlushOutcome {
  readonly sent: number
  readonly left: number
}

/**
 * Respostes que el buidatge ha de guardar perquè algú les miri. `already_checked_in`
 * no: un QR aguantat davant la càmera en genera moltes.
 */
const NEEDS_A_LOOK: ReadonlySet<CheckInStatus> = new Set<CheckInStatus>([
  'not_a_member',
  'member_inactive',
  'event_not_open',
  'ok_walkin_review',
])

/**
 * Els que `check_in` refusa o necessiten mirar-se s'aparten en lloc d'aturar la cua. Un
 * sol buidatge alhora: dos enviarien el mateix i un podria arribar després d'un desfer.
 */
export function flushQueue(): Promise<FlushOutcome> {
  flushing ??= drain().finally(() => {
    flushing = null
  })
  return flushing
}

let flushing: Promise<FlushOutcome> | null = null

/** L'escaneig que el buidatge té en camí, per a qui el vulgui desfer. */
let onTheWire: {
  readonly id: string
  readonly eventId: string
  readonly answer: Promise<Settled | null>
} | null = null

/** Els que s'han desfet: un buidatge amb la llista ja llegida no els envia. */
const dropped = new Set<string>()

/**
 * El que respon el servidor a un escaneig que la pantalla encara mostra com a «desat».
 */
export type Settled =
  | { readonly clientRequestId: string; readonly result: CheckInResult }
  | { readonly clientRequestId: string; readonly refused: true }

const settledListeners = new Set<(answer: Settled) => void>()

export function onSettled(listener: (answer: Settled) => void): () => void {
  settledListeners.add(listener)
  return () => {
    settledListeners.delete(listener)
  }
}

function announce(answer: Settled, cause?: DbError): void {
  if (asking.has(answer.clientRequestId)) {
    if ('result' in answer) asking.set(answer.clientRequestId, { result: answer.result })
    else if (cause !== undefined) asking.set(answer.clientRequestId, { refused: true, cause })
  }
  for (const listener of settledListeners) listener(answer)
}

async function drain(): Promise<FlushOutcome> {
  const waiting = (await pending()).filter((item) => item.held === undefined)
  let sent = 0
  let refused = 0

  for (const item of waiting) {
    if (dropped.has(item.clientRequestId)) continue
    if (!canSendScan(item)) break
    let settle: (answer: Settled | null) => void = () => undefined
    onTheWire = {
      id: item.clientRequestId,
      eventId: item.eventId,
      answer: new Promise((resolve) => {
        settle = resolve
      }),
    }
    let answer: Settled | null = null
    try {
      const result = await checkIn(item)
      if (NEEDS_A_LOOK.has(result.status)) {
        await setHeld(item.clientRequestId, {
          kind: 'answered',
          status: result.status,
          nombre: result.nombre ?? null,
          ...(result.estat === undefined ? {} : { estat: result.estat }),
        })
      } else {
        await dequeue(item.clientRequestId)
      }
      answer = { clientRequestId: item.clientRequestId, result }
      announce(answer)
      sent += 1
    } catch (cause) {
      if (refusesTheScan(cause)) {
        await setHeld(item.clientRequestId, { kind: 'refused', code: cause.code })
        answer = { clientRequestId: item.clientRequestId, refused: true }
        announce(answer, cause)
        refused += 1
        continue
      }
      await bumpTries(item)
      break
    } finally {
      settle(answer)
      onTheWire = null
    }
  }

  return { sent, left: waiting.length - sent - refused }
}

/**
 * `event_not_open` es pot reenviar: parla de l'esdeveniment, no escriu res i passa quan
 * s'obre. Les respostes ja registrades tornarien iguals.
 */
export function resendable(held: Held): boolean {
  return held.kind === 'refused' || held.status === 'event_not_open'
}

/**
 * Després del buidatge en curs i no a dins: aquell ja havia llegit la llista amb les
 * marques.
 */
export async function resendHeld(): Promise<FlushOutcome> {
  for (const item of await pending()) {
    if (item.held !== undefined && resendable(item.held)) {
      await setHeld(item.clientRequestId, null)
    }
  }
  if (flushing !== null) await flushing
  return flushQueue()
}

/** Descarta'n un. La junta ha vist la línia i ho ha resolt a mà. */
export async function discardHeld(clientRequestId: string): Promise<void> {
  await dequeue(clientRequestId)
}

export async function awardPoints(
  userIds: readonly string[],
  eventId: string,
  motivo: string,
  puntos: number,
  /** El mateix en reintentar: si ja s'havien desat, la base no els torna a sumar. */
  requestId: (userId: string) => string,
  /** Per a cada persona que ja els té, abans de passar a la següent. */
  onGiven?: (userId: string) => void,
): Promise<void> {
  // Una crida per persona: `award_points` és la unitat auditada i un error a mitges no
  // ha de desfer les fetes.
  for (const userId of userIds) {
    const { error } = await supabase.rpc('award_points', {
      p_user_id: userId,
      p_event_id: eventId,
      p_motivo: motivo,
      p_puntos: puntos,
      p_client_request_id: requestId(userId),
    })
    if (error) throw new DbError(error)
    onGiven?.(userId)
  }
}

/** Sense resposta no s'ha comprovat res: ni ✓ ni error. */
export function presentationOf(outcome: DoorOutcome): ScanPresentation {
  if (outcome.kind === 'sent') return SCAN_PRESENTATION[outcome.result.status]
  // El color i el senyal de l'error, i paraules pròpies: aquest no s'enviarà sol.
  if (outcome.kind === 'unsaved') {
    return {
      ...SCAN_PRESENTATION.error,
      messageKey: 'scanner.notSaved',
      actionKey: 'scanner.action.notSaved',
    }
  }
  if (outcome.kind === 'failed' && outcome.refused === true) {
    return {
      ...SCAN_PRESENTATION.error,
      messageKey: 'scanner.refused',
      actionKey: 'scanner.action.refused',
    }
  }
  return {
    ...SCAN_PRESENTATION.ok_walkin_review,
    icon: 'alert',
    messageKey: 'scanner.unchecked',
    actionKey: 'scanner.action.unchecked',
  }
}
