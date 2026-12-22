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
 * La porta.
 *
 * Tot passa per `check_in`, que és idempotent sobre `client_request_id`: el
 * mateix id enviat dos cops atorga punts un sol cop i torna el que havia
 * retornat la primera vegada. Això és el que fa segura una cua fora de línia
 * en reenviar-la, i ho fa complir un índex únic parcial, no res d'aquest fitxer.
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
 * Quant espera la porta el servidor abans de deixar d'esperar.
 *
 * Vuit segons. En una connexió que funciona, `check_in` respon molt per sota
 * d'un; amb una sola barra compartida amb una sala, un paquet perdut costa un
 * segon, el següent dos, el següent quatre; així que vuit permeten que una
 * connexió que cau dos cops seguits encara respongui. Molt més, i la persona
 * davant del mòbil es rendeix i torna a aixecar el QR. Molt menys, i una
 * resposta lenta esdevé «en cua», cosa que costa el veredicte: un QR que no ha
 * arribat al servidor no té nom ni estat, només «desat».
 *
 * Rendir-se no perd l'escaneig: ja és a la cua, i el buidatge el torna a enviar
 * amb el mateix id, que `check_in` atorga un sol cop. El que rendir-se no pot
 * fer és retirar una petició que ja és en camí. Un fitxatge abandonat pot
 * arribar després que algú hagi premut «Desfés», i aleshores la persona torna
 * a ser dins sense res a la pantalla que ho digui. Tancar això necessita que
 * `check_in` reconegui un id que ha estat desfet, i això és una migració, no
 * quelcom que aquest fitxer pugui prometre.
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
 * Una crida que no pot durar més que `DOOR_TIMEOUT_MS`, sigui el que sigui
 * que estigui fent.
 *
 * L'ABORT SOL NO L'APLICAVA. supabase-js demana el token d'accés abans de fer
 * el fetch, i un token amb menys de noranta segons de vida espera un refresc
 * de `/token` sense límit propi. Durant aquesta espera no hi ha cap petició que
 * el senyal pugui cancel·lar: l'abort es dispara, ningú no escolta, i la crida
 * es queda penjada tant com duri el refresc (cada hora, i cada vegada que un
 * iPhone torna a l'app amb un token caducat). Per això el termini és una cursa
 * que qui truca perd sempre a temps, i l'abort es conserva per al cas en què el
 * fetch sí que ha començat, perquè no continuï gastant l'única barra que hi ha.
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
 * Tothom qui podria passar per aquesta porta.
 *
 * Qui no és admin rep zero files en lloc d'un error, i això és una trampa que
 * cal anomenar: una llista buida aquí pot voler dir «ningú no ve» o «no tens
 * permís per preguntar», i la pantalla no ha de llegir el segon com el primer.
 */
export async function fetchRoster(eventId: string): Promise<RosterRow[]> {
  return unwrapAs<RosterRow[]>(supabase.rpc('checkin_roster', { p_event_id: eventId }).select('*'))
}

/**
 * Si `check_in` ha refusat l'escaneig en si mateix, i no qui l'ha enviat.
 *
 * NO `isPermanent`, QUE COMPTA 42501, i a `check_in` aquest codi mai no va
 * sobre l'escaneig: és `private.is_admin()` dient que no. És el que rep un
 * mòbil quan la seva sessió ha caducat amb una connexió dolenta i la petició
 * ha sortit com a `anon`, o quan s'ha retirat el rol de junta d'algú. Tractar-
 * ho com a culpa de l'escaneig apartava tots els escaneigs vàlids de la cua
 * durant un buidatge amb el refresc del token perdut, i ningú no els tornava a
 * enviar un cop tornava la sessió. És una fallada com una connexió caiguda:
 * l'entrada es queda i el següent buidatge la prova.
 *
 * El que queda fa referència a la petició: classe 22 (un QR que no és un uuid,
 * 22P02; un QR i un nom alhora, 22023) i classe 23, una restricció que la fila
 * no pot complir. Tornar-los a enviar rep la mateixa resposta.
 */
export function refusesTheScan(cause: unknown): cause is DbError {
  return cause instanceof DbError && /^(?:22|23)/.test(cause.code)
}

/**
 * Un escaneig, tingui o no senyal.
 *
 * La cua s'escriu primer i s'esborra en tenir èxit, en lloc de ser un pla de
 * reserva després d'una fallada: una petició que expira als trenta segons es
 * perdria entre les dues coses.
 *
 * Una cua que no es pot escriure no atura l'escaneig. S'envia igualment
 * (`check_in` és idempotent sobre l'id, existeixi o no una còpia al mòbil) i si
 * arriba, la resposta és tan bona com qualsevol altra. Només si no arriba val
 * la pena dir-ho, i aleshores és `NotSaved`: ningú no l'enviarà més tard, i
 * «en cua» seria una mentida explicada a algú que deixarà passar la persona
 * amb aquesta excusa.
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
 * Què va passar quan algú va ser deixat entrar.
 *
 * `queued` no és una fallada. La persona ha passat la porta; només la fila va
 * tard. Dir a la junta que «ho torni a provar» hi seria un consell que empitjora
 * les coses, així que és un resultat propi amb les seves paraules.
 *
 * Cada resultat porta la petició que el va produir. Desfer-ho necessita el
 * `clientRequestId`, i l'escaneig que el va generar ja ha acabat quan algú
 * arriba al botó: mantenir separats els dos és com es va deixar de perdre l'id.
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
 * Quin dels dos era un escaneig llançat. Fora de línia és la cua treballant.
 *
 * Un temps esgotat també és la cua treballant, i `navigator.onLine` no ho veu:
 * una xarxa saturada continua sent una xarxa. Dir-ne «fallat» faria que la
 * junta tornés a provar, i tornar a provar és una segona petició per una cosa
 * que el buidatge ja anirà a enviar.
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

/**
 * Treure un escaneig enrere, que no és una sola operació.
 *
 * On és la fila decideix què ha de passar, i equivocar-s'hi és pitjor que no
 * oferir el botó: desfer un escaneig en cua contra el servidor tocaria una fila
 * que encara no existeix, i desfer-ne un d'arribat esborrant la cua informaria
 * d'èxit sense canviar res.
 */
export type UndoTarget =
  /** Va arribar. Hi ha una fila, i la RPC auditada és l'única manera de moure-la. */
  | { readonly kind: 'row'; readonly eventId: string; readonly userId: string }
  /** Mai no va sortir. Treure l'entrada de la cua és tot. */
  | { readonly kind: 'queued'; readonly clientRequestId: string }
  /**
   * Es va enviar i mai no va tenir resposta, així que és a la cua I PODRIA ser
   * al servidor: `scan()` deixa una fallada en cua a propòsit, i el buidatge de
   * vint segons pot haver-la fet passar des de llavors. Les dues coses, en
   * aquest ordre. Un temps esgotat també és aquest cas, encara que la seva
   * targeta digui «en cua».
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
 * El que desferia aquest resultat, o null quan la resposta és res.
 *
 * `already_checked_in` és el que sembla desfeable i no ho ha de ser: aquell
 * escaneig no va canviar res, així que el botó desfaria en silenci un fitxatge
 * anterior fet per una altra persona mentre diu que desfà el toc que s'acaba
 * de fer.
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

  // Un QR que mai no va arribar al servidor tampoc no es va resoldre mai a ningú:
  // el token només es converteix en persona dins de `check_in`, així que la cua
  // és tot el que hi ha per guiar-se. Un nom tocat a la llista manual és el cas
  // que pot fer més.
  //
  // Excepte un QR que ha sortit i no ha tingut resposta, per temps o per un
  // tall. Aquell pot haver arribat al
  // servidor, sovint prou per haver quedat fet (es va veure fent-ho mentre això
  // es provava), i esborrar-ne l'entrada de la cua diria «no ha arribat» d'algú
  // que sí és dins. Cap botó és la resposta honesta aquí: la persona es treu de
  // la llista de fitxatges quan la fila aparegui al servidor.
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
  // Primer, fora de la cua. L'altre ordre deixa una finestra on el buidatge
  // recull l'entrada de nou després que el servidor ja hagi rebut l'ordre
  // d'oblidar-la.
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
  // P0002 és la RPC dient que ningú no va ser fitxat. Per a un escaneig del qual
  // dubtàvem, aquesta és la resposta que esperàvem, i l'entrada de la cua que
  // acabem d'esborrar era tota la feina, PER ALT QUE SÀPIGA ARA QUALSEVOL. Una
  // petició abandonada per un temps esgotat pot encara estar de camí, i si arriba
  // després d'això la persona torna a ser dins. Vegeu `DOOR_TIMEOUT_MS`: tancar-ho
  // és una migració.
  if (mayBeMissing && error.code === 'P0002') return
  throw new DbError(error)
}

export interface FlushOutcome {
  readonly sent: number
  readonly left: number
}

/**
 * Les respostes que un buidatge no ha de tragar.
 *
 * A la porta, aquestes van a la targeta perquè algú hi actuï. Des d'un buidatge
 * no hi ha targeta: l'escaneig es va «desar» fa una hora i la persona fa estona
 * que és dins. Esborrar-lo deixaria un desconegut, o algú que ningú no ha
 * cobrat, sense cap rastre a cap pantalla.
 *
 * No `already_checked_in`. Un QR aixecat davant la lent sense senyal es llegeix
 * cada dos segons i es posa a la cua cada cop; el primer arriba i la resta
 * tornen «ja és dins». Guardar-les enterraria els de dalt sota soroll sobre una
 * sola persona que, en realitat, és dins.
 */
const NEEDS_A_LOOK: ReadonlySet<CheckInStatus> = new Set<CheckInStatus>([
  'not_a_member',
  'member_inactive',
  'event_not_open',
  'ok_walkin_review',
])

/**
 * Envia tot el que espera. S'atura al primer error en lloc de martellejar.
 *
 * EXCEPTE UN ERROR QUE MAI NO DEIXARÀ DE FALLAR. Un escaneig sobre el qual
 * `check_in` aixeca un error (un token que no és un uuid, llegit del QR d'algú
 * altre sense senyal) solia quedar al davant i acabava cada execució en el
 * mateix lloc, així que mai no s'enviava res de darrere. Ara es posa a part,
 * marcat amb el codi que ha rebut, i l'execució continua. Un escaneig que no és
 * nostre però ben format no aixeca res: `check_in` respon `not_a_member`, i
 * això és l'altra cosa que es posa a part, amb totes les respostes de
 * `NEEDS_A_LOOK`. Es guarden totes dues en lloc d'esborrar-les: algú ha passat
 * per la porta i la junta ha de veure qui (`HeldScans`).
 *
 * UN A UN. El crida un temporitzador de vint segons, l'esdeveniment `online` i
 * les dues pantalles de porta, i amb un termini de vuit segons per element dues
 * execucions es solapen fàcilment. Dues execucions llegeixen la mateixa
 * instantània i envien les mateixes entrades dos cops. `check_in` ho fa
 * inofensiu per als punts, però la segona còpia és una petició que pot encara
 * estar de camí després d'un desfer. Qui arriba durant una execució rep la
 * resposta d'aquella execució.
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
 * Què va dir finalment el servidor sobre un escaneig que havia quedat a la cua.
 *
 * `scan()` respon «desat» i la pantalla ho dibuixa; la resposta arriba més
 * tard, en un buidatge que cap pantalla no espera. Sense això, la fila seguia
 * dient «desat, s'enviarà» fins que es recarregava la pàgina, molt després que
 * el comptador de la cua hagués arribat a zero.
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
 * Si tornar a enviar un escaneig retingut podria obtenir una altra resposta.
 *
 * `event_not_open` sí que pot: és sobre l'esdeveniment, no sobre l'escaneig.
 * Despublicat durant deu minuts per error, cada escaneig buidat en aquests
 * deu minuts va tornar amb ell, i sense manera de tornar-los a enviar es van
 * quedar apartats per sempre. `check_in` el contesta abans d'escriure res, de
 * manera que el mateix id passa quan l'esdeveniment ja és obert.
 *
 * Les altres respostes no: o bé ja han quedat registrades, i el mateix id
 * torna la mateixa resposta, o bé són errors de la petició, que també haurien
 * de tornar iguals. Es deixen passar pel cas que ningú no hagi pensat encara,
 * al preu d'una petició cadascuna.
 */
export function resendable(held: Held): boolean {
  return held.kind === 'refused' || held.status === 'event_not_open'
}

/**
 * Els escaneigs retinguts que podrien obtenir una altra resposta
 * (`resendable`), enviats una vegada més.
 *
 * DESPRÉS DEL BUIDATGE QUE ES FA, NO DINS D'ELL. Un buidatge ja en marxa havia
 * llegit la seva llista abans que es treguessin les marques, i `flushQueue`
 * dona a qui el crida el buidatge en curs, així que el botó no hauria fet res
 * de visible.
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
  /** Per a cada persona que ja els té, abans de passar a la següent. */
  onGiven?: (userId: string) => void,
): Promise<void> {
  // Una crida per cada un, i no una sola amb un array: award_points és la
  // unitat auditada, i un error parcial que ja hagi acreditat quatre persones
  // ha de deixar aquestes quatre acreditades.
  for (const userId of userIds) {
    const { error } = await supabase.rpc('award_points', {
      p_user_id: userId,
      p_event_id: eventId,
      p_motivo: motivo,
      p_puntos: puntos,
    })
    if (error) throw new DbError(error)
    onGiven?.(userId)
  }
}

/**
 * Com es dibuixa un resultat, en qualsevol lloc on es dibuixi.
 *
 * Un escaneig en cua pren la presentació de «dins, però mira-ho més tard».
 * No és un èxit —encara no s'ha comprovat res contra la base de dades— ni
 * tampoc un error, perquè la persona ja ha entrat. `ok_walkin_review` ja vol
 * dir exactament això, així que té la mateixa marca amb un senyal al costat i
 * el mateix doble avís sonor.
 *
 * PRENDEIX EL SENYAL, NO LES PARAULES. Allò que es va prendre sencer portava
 * també `actionKey`, que per a `ok_walkin_review` diu «assegura't que paguen
 * abans d'entrar» —dit d'algú que el servidor mai no ha contestat, en una porta
 * on l'activitat pot ser gratuïta—. `messageKey` ja s'estava substituint pel
 * mateix motiu i la línia de sota se'n va descuidar.
 *
 * Va a null en lloc de rebre una frase de cua pròpia: la línia d'acció és el
 * que la persona que té el mòbil ha de fer ara, i amb l'escaneig a salvo a la
 * cua no hi ha res a fer. Inventar-ne una repetiria el titular, que ja diu que
 * està desat i que s'enviarà quan hi hagi senyal.
 */
export function presentationOf(outcome: DoorOutcome): ScanPresentation {
  if (outcome.kind === 'sent') return SCAN_PRESENTATION[outcome.result.status]
  // El color i el senyal de l'error, i paraules pròpies: «no s'ha pogut
  // connectar, ja s'enviarà sol» és el que diu un escaneig fallit, i aquest no ho farà.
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
  if (outcome.kind === 'queued') {
    return { ...SCAN_PRESENTATION.ok_walkin_review, messageKey: 'scanner.queued', actionKey: null }
  }
  return SCAN_PRESENTATION.error
}
