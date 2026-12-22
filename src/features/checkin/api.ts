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
 * Fitxar des d'on ets. La distància no es calcula aquí perquè les coordenades de
 * l'esdeveniment no surten de la base.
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
 * Els errors van separats perquè cadascun porta a un consell diferent. Alta precisió:
 * amb antenes el marge és de centenars de metres.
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
 * Moment i posició es graven aquí: compta on eres en prémer. El servidor refusa hores
 * fora de la finestra.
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

/** El compte no pot fitxar, i reenviar-ho no ho canvia. */
const isForbidden = (cause: unknown) => cause instanceof DbError && cause.code === '42501'

/**
 * Els que envia el botó. El veredicte es llegeix a la pantalla: si la cua també els
 * enviés, un «lluny» que ja s'ha vist tornaria com a avís. Només en surten els que
 * es queden a la cua.
 */
const byButton = new Set<string>()

/**
 * La cua s'escriu primer i s'esborra en aterrar. L'`id` fa que reenviar no pagui dues
 * vegades.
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
    if (isForbidden(cause)) {
      if (saved) await drop(HERE, item.id)
      throw cause
    }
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

/** Les classes 22 i 23 no aturen la cua: tornarien a fallar igual. Un sol buidatge alhora. */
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
      // Enviat no vol dir fitxat: el refús del servidor s'ha de dir a qui va prémer.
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
      if (isForbidden(cause)) {
        rememberFailed({
          owner: item.owner,
          id: item.id,
          eventId: item.eventId,
          estat: 'refusat',
          metres: null,
          takenAt: item.takenAt,
        })
        await drop(HERE, item.id)
        sent += 1
        continue
      }
      await retryLater(HERE, item.id)
      if (cause instanceof DbError && /^2[23]/.test(cause.code)) continue
      break
    }
  }
  return sent
}
