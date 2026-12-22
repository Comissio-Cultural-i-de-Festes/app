import { withDeadline } from '@/features/door/api'
import { DbError, isPermanent } from '@/lib/db'
import {
  HERE,
  NotSaved,
  type Queued,
  drop,
  isMine,
  put,
  queueOwner,
  retryLater,
  waiting,
} from '@/lib/queue'
import { isSessionOf } from '@/lib/queueSession'
import { supabase } from '@/lib/supabase'

import { forgetFailedAt, rememberFailed } from './failed'

/**
 * Fitxar des d'on ets.
 *
 * El servidor decideix, no aquest fitxer: envia la posició tal com la dóna el
 * navegador i el veredicte torna dient si val. No hi ha cap comparació de
 * distàncies aquí a posta — una regla que viu al client és una regla que es
 * pot reescriure, i les coordenades de l'esdeveniment no surten mai de la base
 * justament per això.
 */

/** El que pot sortir malament abans d'arribar a preguntar-ho al servidor. */
export type PositionError = 'denied' | 'unavailable' | 'timeout' | 'unsupported'

export type Verdict =
  | {
      readonly estat: 'fet'
      readonly punts: number
      readonly metres: number
      readonly walkin: boolean
    }
  | { readonly estat: 'ja_hi_ets'; readonly quan: string }
  | { readonly estat: 'lluny'; readonly metres: number; readonly radi: number }
  | { readonly estat: 'tancat'; readonly obre: string | null; readonly tanca: string | null }
  | { readonly estat: 'sense_lloc' }
  | { readonly estat: 'no_hi_es' }

export interface Fix {
  readonly lat: number
  readonly lng: number
  readonly precisio: number | null
}

/**
 * On ets, o per què no se sap.
 *
 * Els tres errors separats i no un de sol: porten a consells diferents.
 * «Denegat» vol dir anar als ajustos, «no disponible» vol dir sortir a fora, i
 * «temps esgotat» vol dir tornar-ho a provar. «No s'ha pogut» no és cap consell.
 *
 * `enableHighAccuracy` encén el GPS de debò en comptes de deduir-ho de les
 * antenes, que és la diferència entre vint metres i cinc-cents — i cinc-cents
 * dins d'un edifici és no saber en quin edifici ets.
 */
export function getFix(timeoutMs = 15_000): Promise<Fix> {
  if (typeof navigator.geolocation === 'undefined') {
    return Promise.reject(new PositionFailure('unsupported'))
  }

  return new Promise<Fix>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          // `accuracy` és el radi del cercle de confiança en metres. El
          // servidor l'afegeix al radi de l'esdeveniment, amb topall.
          precisio: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null,
        })
      },
      (err) => {
        reject(
          new PositionFailure(
            err.code === err.PERMISSION_DENIED
              ? 'denied'
              : err.code === err.TIMEOUT
                ? 'timeout'
                : 'unavailable',
          ),
        )
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0 },
    )
  })
}

export class PositionFailure extends Error {
  readonly kind: PositionError
  constructor(kind: PositionError) {
    super(kind)
    this.name = 'PositionFailure'
    this.kind = kind
  }
}

/**
 * Un fitxatge esperant cobertura.
 *
 * El moment i la posició queden gravats aquí i s'envien tal com eren, perquè
 * el que val és on eres quan hi eres i no on ets quan torna la xarxa. El
 * servidor no es creu l'hora: la refusa si cau fora de la finestra.
 */
export interface QueuedCheckin extends Queued {
  readonly id: string
  readonly eventId: string
  readonly lat: number
  readonly lng: number
  readonly precisio: number | null
  readonly takenAt: number
}

async function send(item: QueuedCheckin): Promise<Verdict> {
  const { data, error } = await withDeadline((signal) =>
    supabase
      .rpc('check_in_here', {
        p_event_id: item.eventId,
        p_lat: item.lat,
        p_lng: item.lng,
        // Els tipus generats diuen `number | undefined` perquè el paràmetre té
        // valor per defecte. Null i undefined arriben igual a Postgres, però amb
        // exactOptionalPropertyTypes s'han de dir diferent.
        ...(item.precisio === null ? {} : { p_precisio_m: item.precisio }),
        p_client_request_id: item.id,
        p_taken_at: new Date(item.takenAt).toISOString(),
      })
      .abortSignal(signal),
  )
  if (error) throw new DbError(error)
  return data as unknown as Verdict
}

/**
 * Els que envia el botó. El veredicte es llegeix a la pantalla: si la cua també els
 * enviés, un «lluny» que ja s'ha vist tornaria com a avís. Només en surten els que
 * es queden a la cua.
 */
const byButton = new Set<string>()

/**
 * Fitxa, i si no hi arriba, s'ho apunta.
 *
 * La cua s'escriu primer i s'esborra en aterrar, igual que a la porta: una
 * petició que es penja trenta segons en una masia quedaria perduda entre les
 * dues. L'`id` es genera un sol cop i és el que fa que reenviar-ho no pagui
 * dues vegades.
 */
export async function checkInHere(eventId: string, fix: Fix): Promise<Verdict> {
  const item: QueuedCheckin = {
    id: crypto.randomUUID(),
    eventId,
    lat: fix.lat,
    lng: fix.lng,
    precisio: fix.precisio,
    takenAt: Date.now(),
    at: Date.now(),
    tries: 0,
  }
  byButton.add(item.id)
  const saved = await put(HERE, item)

  try {
    const verdict = await send(item)
    if (saved) await drop(HERE, item.id)
    if (verdict.estat === 'fet' || verdict.estat === 'ja_hi_ets') {
      forgetFailedAt(eventId, queueOwner())
    }
    return verdict
  } catch (cause) {
    // Un refús del servidor es diu com a tal, desat o no: «no s'ha pogut
    // desar» enviaria algú a buscar cobertura per a una cosa que no la necessita.
    if (!saved && isPermanent(cause)) throw cause
    // Ni a la cua ni al servidor. «Ho hem apuntat» seria mentida: no sortirà
    // sol, i qui ho llegeix es queda tranquil sense els punts.
    if (!saved) throw new NotSaved(cause)
    // Es queda a la cua a posta. Si el veredicte hagués estat «lluny» el
    // servidor ja hauria contestat: arribar aquí vol dir que no hi ha arribat.
    await retryLater(HERE, item.id)
    byButton.delete(item.id)
    throw cause
  }
}

export async function queuedCheckins(): Promise<QueuedCheckin[]> {
  return waiting<QueuedCheckin>(HERE)
}

/**
 * Envia el que hi ha esperant. S'atura a la primera que no hi arriba.
 *
 * Una que el servidor refusa per com és —classes 22 i 23— no atura les altres:
 * tornarà a dir el mateix cada vegada, i al davant de la fila deixava sense
 * enviar tot el que hi havia al darrere. El 42501 no, que és de qui crida i no
 * del fitxatge: una sessió perduda que tornarà.
 *
 * Un buidatge a la vegada, com el de la porta: el criden un temporitzador i `online`,
 * i dos alhora enviarien el mateix.
 */
export function flushCheckins(): Promise<number> {
  flushing ??= drain().finally(() => {
    flushing = null
  })
  return flushing
}

let flushing: Promise<number> | null = null

async function drain(): Promise<number> {
  let sent = 0
  for (const item of await queuedCheckins()) {
    if (byButton.has(item.id)) continue
    if (!isMine(item) || !(await withDeadline(() => isSessionOf(item.owner)).catch(() => false)))
      break
    try {
      const verdict = await send(item)
      // Enviat no vol dir fitxat. El servidor pot contestar «lluny», «tancat»,
      // «sense lloc» o «no hi és», i aleshores la cua ja no hi té res a fer
      // però la persona sí que ha de saber-ho: sense això, esborràvem la
      // prova que havia premut el botó i mai no s'assabentava que no tenia els
      // punts.
      if (verdict.estat !== 'fet' && verdict.estat !== 'ja_hi_ets') {
        rememberFailed({
          owner: item.owner,
          id: item.id,
          eventId: item.eventId,
          estat: verdict.estat,
          metres: verdict.estat === 'lluny' ? verdict.metres : null,
          takenAt: item.takenAt,
        })
      }
      await drop(HERE, item.id)
      sent += 1
    } catch (cause) {
      await retryLater(HERE, item.id)
      if (cause instanceof DbError && /^2[23]/.test(cause.code)) continue
      break
    }
  }
  return sent
}
