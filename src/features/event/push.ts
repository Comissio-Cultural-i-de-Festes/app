import { env } from '@/config/env'
import { supabase } from '@/lib/supabase'

/**
 * Subscripció als avisos de la revelació. El permís només es demana després d'un «Sí, avisa'm»:
 * un cop denegat, no es pot tornar a demanar des de la pàgina.
 */

export type PushOutcome =
  | { readonly ok: true }
  /** Aquest navegador no en té, o no és una app instal·lada a iOS. */
  | { readonly ok: false; readonly reason: 'unsupported' }
  /** No hi ha clau VAPID configurada: la instal·lació no té push. */
  | { readonly ok: false; readonly reason: 'unconfigured' }
  /** La persona ha dit que no al diàleg del sistema. */
  | { readonly ok: false; readonly reason: 'denied' }
  | { readonly ok: false; readonly reason: 'failed' }

/**
 * La clau VAPID és base64url, que `atob` no entén (`InvalidCharacterError`). Torna un
 * `ArrayBuffer`: el de `Uint8Array.from` no encaixa amb el tipus `BufferSource`.
 */
function urlBase64ToBytes(base64: string): ArrayBuffer {
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
  const binary = atob(padded.replace(/-/g, '+').replace(/_/g, '/'))
  const buffer = new ArrayBuffer(binary.length)
  const view = new Uint8Array(buffer)
  for (let i = 0; i < binary.length; i++) view[i] = binary.charCodeAt(i)
  return buffer
}

/** Dues claus VAPID, byte a byte: els `ArrayBuffer` no es comparen amb `===`. */
export function sameKey(a: ArrayBuffer, b: ArrayBuffer): boolean {
  if (a.byteLength !== b.byteLength) return false
  const x = new Uint8Array(a)
  const y = new Uint8Array(b)
  return x.every((byte, i) => byte === y[i])
}

/** Si val la pena ensenyar el bloc que demana el permís. */
export function pushAvailable(): boolean {
  return (
    env.vapidPublicKey !== '' &&
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window &&
    // Ja denegat vol dir per sempre des d'aquí: ensenyar el bloc seria oferir
    // una cosa que no es pot tornar a demanar.
    Notification.permission !== 'denied'
  )
}

/** I si ja està subscrit, per no tornar-ho a oferir. */
export function pushGranted(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window
    ? Notification.permission === 'granted'
    : false
}

export type PushState = 'granted' | 'default' | 'denied'

/** El permís d'aquest mòbil, o `null` si aquí no hi pot haver avisos. */
export function pushState(): PushState | null {
  if (env.vapidPublicKey === '' || typeof window === 'undefined') return null
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null
  return 'Notification' in window ? Notification.permission : null
}

export async function subscribeToPush(): Promise<PushOutcome> {
  if (env.vapidPublicKey === '') return { ok: false, reason: 'unconfigured' }
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return { ok: false, reason: 'unsupported' }
  }

  if ((await demanaPermis()) !== 'granted') return { ok: false, reason: 'denied' }
  // La mateixa execució que el repàs d'arrencada: dos `subscribe` alhora es trepitgen.
  return (await ensureSubscriptionSaved()) ? { ok: true } : { ok: false, reason: 'failed' }
}

/** Cada quant es mira si el permís ja ha canviat. */
const MIRA_MS = 400

/** En una app instal·lada a l'iPhone la promesa pot no tornar: també val el permís que ja consta. */
function demanaPermis(): Promise<NotificationPermission> {
  return new Promise((resolve) => {
    const fet = (permis: NotificationPermission) => {
      clearInterval(mira)
      resolve(permis)
    }
    const mira = setInterval(() => {
      if (Notification.permission !== 'default') fet(Notification.permission)
    }, MIRA_MS)
    Notification.requestPermission().then(fet, () => {
      fet(Notification.permission)
    })
  })
}

/** El que s'espera cada pas. El primer cop, el service worker encara s'ha de baixar sencer. */
const LIMIT_MS = 20_000

/** Sense límit, un pas que no torna deixa el botó encallat i la resta d'intents esperant-lo. */
function ambLimit<T>(pas: PromiseLike<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('push: el navegador no contesta'))
    }, LIMIT_MS)
    pas.then(
      (valor) => {
        clearTimeout(timer)
        resolve(valor)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error instanceof Error ? error : new Error(String(error)))
      },
    )
  })
}

/**
 * S'ha de desar per l'RPC (migració 51). Un upsert a `push_subscription` dóna `42501` perquè
 * `authenticated` no hi té SELECT, i no n'hi ha de tenir: les claus permeten enviar avisos.
 */
async function saveSubscription(endpoint: string, p256dh: string, auth: string): Promise<boolean> {
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: endpoint,
    p_p256dh: p256dh,
    p_auth: auth,
  })
  if (error) {
    // Es registra. La versió d'abans se'l menjava, i per això un permís
    // concedit amb el desat trencat semblava un èxit durant setmanes.
    console.error('[push] subscripció no desada', error.code, error.message)
    return false
  }
  return true
}

/**
 * Feta amb una clau VAPID antiga: el servei de push en rebutja els enviaments sense avisar. Si el
 * navegador no diu la clau (Safari antic), no es toca, per no canviar l'endpoint a cada sessió.
 */
function keyIsStale(subscription: PushSubscription): boolean {
  const current = subscription.options?.applicationServerKey
  if (current === null || current === undefined) return false
  return !sameKey(current, urlBase64ToBytes(env.vapidPublicKey))
}

/**
 * Deixa el navegador subscrit amb la clau actual i la subscripció desada: tenir el permís no vol
 * dir que el servidor la tingui. Es crida en arrencar i des de la targeta, una execució alhora
 * (dos unsubscribe/subscribe a la vegada deixarien una òrfena). Sense xarxa no toca res.
 */
let inFlight: Promise<boolean> | null = null

export function ensureSubscriptionSaved(): Promise<boolean> {
  inFlight ??= ensure().finally(() => {
    inFlight = null
  })
  return inFlight
}

async function ensure(): Promise<boolean> {
  if (env.vapidPublicKey === '') return false
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return false
  if (!pushGranted()) return false
  if (!navigator.onLine) return false

  try {
    // El registra `vite-plugin-pwa`; aquí només s'espera.
    const { pushManager } = await ambLimit(navigator.serviceWorker.ready)
    let subscription = await ambLimit(pushManager.getSubscription())

    if (subscription !== null && keyIsStale(subscription)) {
      // Dessubscriure abans: un `subscribe` amb una altra clau sobre la vella
      // llança.
      await ambLimit(subscription.unsubscribe())
      subscription = null
    }
    subscription ??= await ambLimit(
      pushManager.subscribe({
        // Obligatori a Chrome: les subscripcions invisibles es refusen.
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToBytes(env.vapidPublicKey),
      }),
    )

    const json = subscription.toJSON()
    const p256dh = json.keys?.p256dh
    const auth = json.keys?.auth
    if (json.endpoint === undefined || p256dh === undefined || auth === undefined) {
      return false
    }

    return await ambLimit(saveSubscription(json.endpoint, p256dh, auth))
  } catch {
    return false
  }
}
