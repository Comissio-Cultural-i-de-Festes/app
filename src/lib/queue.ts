/**
 * IndexedDB i no localStorage (asíncron i sobreviu). El `client_request_id` es genera
 * un sol cop i `check_in` és idempotent.
 */

const DB_NAME = 'comi'
const DB_VERSION = 4

/** Les quatre cues comparteixen base i maquinària. */
export const SCANS = 'checkin-queue'
export const IDEAS = 'idea-queue'
export const HERE = 'here-queue'
export const PROVES = 'gimcana-queue'

/**
 * Cada fila porta qui l'ha fet i només s'envia amb aquella sessió (les de l'escàner,
 * amb qualsevol de la junta). Les altres esperen fins a `STALE_MS`.
 */
interface Owned {
  readonly owner?: string | undefined
}

let owner: string | null = null
let junta = false

/** Ho diu `App` cada vegada que sap de qui és la sessió, abans de pintar-la. */
export function setQueueOwner(userId: string | null): void {
  if (userId !== owner) junta = false
  owner = userId
}

export function queueOwner(): string | undefined {
  return owner ?? undefined
}

/** I si és de la junta, quan arriba el perfil. */
export function setQueueJunta(isJunta: boolean): void {
  junta = isJunta
}

/**
 * Es torna a mirar abans de cada enviament, perquè la sessió pot canviar a mig
 * buidatge.
 */
export function isMine(row: Owned): boolean {
  return row.owner === undefined || row.owner === owner
}

/** El mateix per a un escaneig, que també pot sortir amb algú altre de la junta. */
export function canSendScan(scan: QueuedScan): boolean {
  return junta || isMine(scan)
}

function ownerOf(storeName: string, row: Owned & { readonly userId?: unknown }) {
  if (row.owner !== undefined || storeName !== IDEAS) return row.owner
  return typeof row.userId === 'string' ? row.userId : undefined
}

function signed<T extends Owned>(row: T): T {
  return owner === null || row.owner !== undefined ? row : { ...row, owner }
}

export interface QueuedScan extends Owned {
  /** Generat en el moment de l'escaneig. La clau d'idempotència. */
  readonly clientRequestId: string
  readonly eventId: string
  readonly qrToken: string | null
  readonly userId: string | null
  readonly at: number
  /** Quantes vegades ha fallat l'enviament. Només per mostrar un número. */
  readonly tries: number
  /** Es posa quan ja no espera ser enviat, i el motiu. Vegeu `Held`. */
  readonly held?: Held | undefined
}

/** Escanejos que ja no s'envien i que la junta ha de mirar. */
export type Held =
  /** El servidor refusa l'escaneig amb aquest SQLSTATE: reintentar-lo bloquejaria la cua. */
  | { readonly kind: 'refused'; readonly code: string }
  /** Ha arribat i cal que algú actuï. L'estat i el nom serveixen per trobar la persona. */
  | {
      readonly kind: 'answered'
      readonly status: string
      readonly nombre: string | null
      readonly estat?: string
    }

/**
 * Safari pot no contestar mai en obrir la base: sense límit l'escaneig ni s'enviaria.
 * Només cobreix l'obertura.
 */
export const OPEN_DEADLINE_MS = 3_000

/**
 * Només es desa una connexió que funciona: desar la promesa fallida feia dir «a la cua»
 * sense escriure res.
 */
let connection: IDBDatabase | null = null
/** Un intent a la vegada, compartit per qui ho demani mentre corre. */
let opening: Promise<IDBDatabase | null> | null = null
/**
 * Les obertures van en ordre, així que no se'n fa una segona fins que ha passat
 * `STALLED_RETRY_MS`. Si la pendent arriba, s'adopta.
 */
let heldBackUntil = 0

/** Quant temps després d'una obertura encallada pot tornar a provar la crida. */
export const STALLED_RETRY_MS = 30_000

const reconnected = new Set<() => void>()

/** Per a les pantalles que han dit «aquest mòbil no pot tenir cua», perquè tornin a preguntar. */
export function onReconnect(listener: () => void): () => void {
  reconnected.add(listener)
  return () => {
    reconnected.delete(listener)
  }
}

function open(): Promise<IDBDatabase | null> {
  if (connection !== null) return Promise.resolve(connection)
  if (Date.now() < heldBackUntil) return Promise.resolve(null)
  opening ??= connect(DB_VERSION).finally(() => {
    opening = null
  })
  return opening
}

function connect(version: number | undefined): Promise<IDBDatabase | null> {
  return new Promise<IDBDatabase | null>((resolve) => {
    // Navegació privada a iOS o emmagatzematge bloquejat: la porta funciona sense cua.
    if (typeof indexedDB === 'undefined') {
      resolve(null)
      return
    }
    let request: IDBOpenDBRequest
    try {
      request = version === undefined ? indexedDB.open(DB_NAME) : indexedDB.open(DB_NAME, version)
    } catch {
      resolve(null)
      return
    }

    const timer = setTimeout(() => {
      heldBackUntil = Date.now() + STALLED_RETRY_MS
      resolve(null)
    }, OPEN_DEADLINE_MS)
    const settle = (db: IDBDatabase | null) => {
      clearTimeout(timer)
      resolve(db)
    }

    request.onupgradeneeded = () => {
      upgrade(request.result)
    }
    request.onsuccess = () => {
      // Cal avisar les pantalles que havien dit que no hi havia cua.
      const toldNo = heldBackUntil !== 0
      heldBackUntil = 0
      const db = adopt(request.result)
      settle(db)
      if (toldNo) for (const listener of reconnected) listener()
    }
    request.onerror = () => {
      heldBackUntil = 0
      // Una pestanya antiga obre la base a la versió que tingui (només s'afegeixen
      // magatzems).
      if (version !== undefined && request.error?.name === 'VersionError') {
        void connect(undefined).then(settle)
        return
      }
      settle(null)
    }
    request.onblocked = () => {
      heldBackUntil = Number.POSITIVE_INFINITY
      settle(null)
    }
  })
}

function upgrade(db: IDBDatabase): void {
  if (!db.objectStoreNames.contains(SCANS)) {
    db.createObjectStore(SCANS, { keyPath: 'clientRequestId' })
  }
  // Afegit a la versió 2. Una base de dades existent s'actualitza al lloc, així
  // que un mòbil amb escaneigs ja en espera els conserva.
  if (!db.objectStoreNames.contains(IDEAS)) {
    db.createObjectStore(IDEAS, { keyPath: 'id' })
  }
  // Versió 3: fitxar pel lloc on ets.
  if (!db.objectStoreNames.contains(HERE)) {
    db.createObjectStore(HERE, { keyPath: 'id' })
  }
  // La versió 4 (gimcana) desa el Blob de la foto.
  if (!db.objectStoreNames.contains(PROVES)) {
    db.createObjectStore(PROVES, { keyPath: 'id' })
  }
}

/** Cal tancar en `versionchange`, o la pestanya nova no pot desar. */
function adopt(db: IDBDatabase): IDBDatabase {
  // Dos intents poden reeixir tots dos si un dels anteriors ha contestat tard.
  if (connection !== null && connection !== db) {
    db.close()
    return connection
  }
  connection = db
  const forget = () => {
    if (connection === db) connection = null
  }
  db.onversionchange = () => {
    db.close()
    forget()
  }
  db.onclose = forget
  return db
}

type Outcome<T> = { readonly ok: true; readonly value: T } | { readonly ok: false }

/** Es resol en confirmar la transacció, no la petició. */
function run<T>(
  storeName: string,
  mode: IDBTransactionMode,
  body: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<Outcome<T>> {
  return open().then(
    (db) =>
      new Promise<Outcome<T>>((resolve) => {
        if (db === null) {
          resolve({ ok: false })
          return
        }
        let request: IDBRequest<T>
        let tx: IDBTransaction
        try {
          tx = db.transaction(storeName, mode)
          request = body(tx.objectStore(storeName))
        } catch {
          // El navegador ha tancat la connexió sense avisar. Es tanca abans de reobrir perquè no
          // quedi bloquejada.
          db.close()
          if (connection === db) connection = null
          resolve({ ok: false })
          return
        }
        tx.oncomplete = () => {
          resolve({ ok: true, value: request.result })
        }
        tx.onerror = () => {
          resolve({ ok: false })
        }
        tx.onabort = () => {
          resolve({ ok: false })
        }
      }),
  )
}

/** No desat ni arribat: la pantalla no pot dir «desat». */
export class NotSaved extends Error {
  constructor(cause: unknown) {
    super('it could not be written to the on-device queue, and it was not sent', { cause })
    this.name = 'NotSaved'
  }
}

/**
 * Qualsevol cosa que contenen les cues: una clau, quan va passar, i quantes
 * vegades ha fallat.
 */
export interface Queued extends Owned {
  readonly at: number
  readonly tries: number
}

/** Per avisar a la porta, abans que hi hagi cua de gent, que aquest mòbil no pot desar. */
export async function usable(): Promise<boolean> {
  return (await open()) !== null
}

/** Cert només si és al disc; si és fals, la pantalla no pot dir «a la cua». */
export async function enqueue(scan: QueuedScan): Promise<boolean> {
  return (await run(SCANS, 'readwrite', (store) => store.put(signed(scan)))).ok
}

export async function dequeue(clientRequestId: string): Promise<boolean> {
  return (await run(SCANS, 'readwrite', (store) => store.delete(clientRequestId))).ok
}

/**
 * Els que aquesta sessió pot enviar. El més antic primer: la cua de la porta és
 * una cua, no una pila.
 */
export async function pending(): Promise<QueuedScan[]> {
  const rows = await run<QueuedScan[]>(
    SCANS,
    'readonly',
    (store) => store.getAll() as IDBRequest<QueuedScan[]>,
  )
  return (rows.ok ? rows.value : []).filter(canSendScan).sort((a, b) => a.at - b.at)
}

/** Només les files de la sessió d'ara. Per defecte, l'escàner. */
export async function count(storeName: string = SCANS): Promise<number> {
  return (await waiting(storeName)).length
}

/**
 * Llegir i escriure en la mateixa transacció, perquè un intent fallit no revisqui una
 * fila desfeta.
 */
export async function bumpTries(scan: QueuedScan): Promise<void> {
  await retryLater(SCANS, scan.clientRequestId)
}

/** El mateix per a qualsevol cua: un intent més, i mai una fila que ja no hi és. */
export async function retryLater(storeName: string, key: string): Promise<void> {
  await change<Queued>(storeName, key, (row) => ({ ...row, tries: row.tries + 1 }))
}

/** Aparta una entrada o la hi torna (`null`). Si ja no hi és, no es torna a escriure. */
export async function setHeld(clientRequestId: string, held: Held | null): Promise<void> {
  await change<QueuedScan>(SCANS, clientRequestId, (row) => ({ ...row, held: held ?? undefined }))
}

/** Llegeix i reescriu una entrada dins d'una sola transacció, si hi és. */
async function change<T>(storeName: string, key: string, edit: (row: T) => T): Promise<void> {
  await run(storeName, 'readwrite', (store) => {
    const current = store.get(key) as IDBRequest<T | undefined>
    // `addEventListener` i no `onsuccess`: `run` es queda aquell per resoldre.
    current.addEventListener('success', () => {
      const row = current.result
      if (row !== undefined) store.put(edit(row))
    })
    return current
  })
}

/**
 * En tancar sessió només es treu el d'aquest compte, també el de l'escàner. `de` quan
 * la sessió ja no hi és.
 */
export async function clearAllQueues(de: string | null = owner): Promise<void> {
  await Promise.all(
    [SCANS, IDEAS, HERE, PROVES].map((name) =>
      run(name, 'readwrite', (store) => {
        const all = store.getAll() as IDBRequest<(Owned & Record<string, unknown>)[]>
        all.addEventListener('success', () => {
          const key = name === SCANS ? 'clientRequestId' : 'id'
          for (const row of all.result) {
            const seu = ownerOf(name, row)
            if (seu === undefined || seu === de) store.delete(String(row[key]))
          }
        })
        return all
      }),
    ),
  )
}

/** Quant s'espera que torni qui va deixar feina en aquest mòbil. */
export const STALE_MS = 14 * 24 * 60 * 60 * 1000

/**
 * Treu el que un altre compte va deixar fa massa, que porta on era i què hi va fer.
 *
 * Els escanejos no: surten amb qualsevol de la junta, i cada un és una persona que
 * és dins.
 */
export async function dropStale(now = Date.now()): Promise<void> {
  if (owner === null) return
  await Promise.all(
    [IDEAS, HERE, PROVES].map((name) =>
      run(name, 'readwrite', (store) => {
        const all = store.getAll() as IDBRequest<(Queued & { readonly id: string })[]>
        all.addEventListener('success', () => {
          for (const row of all.result) {
            const seu = ownerOf(name, row)
            const vell = seu !== undefined && seu !== owner && now - row.at > STALE_MS
            if (vell) store.delete(row.id)
          }
        })
        return all
      }),
    ),
  )
}

/**
 * Dona amo als fitxatges per ubicació que va desar una versió que no el deia, o els
 * treu si no se sap de qui són: enviar-los podria fitxar algú que no hi era.
 */
export async function settleOrphans(de: string | null): Promise<void> {
  await run(HERE, 'readwrite', (store) => {
    const all = store.getAll() as IDBRequest<(Queued & { readonly id: string })[]>
    all.addEventListener('success', () => {
      for (const row of all.result) {
        if (row.owner !== undefined) continue
        if (de === null) store.delete(row.id)
        else store.put({ ...row, owner: de })
      }
    })
    return all
  })
}

// ── els mateixos verbs per a qualsevol magatzem ──

/** Cert només quan ja és al disc. Vegeu `enqueue`. */
export async function put<T extends Queued>(storeName: string, item: T): Promise<boolean> {
  return (await run(storeName, 'readwrite', (store) => store.put(signed(item)))).ok
}

export async function drop(storeName: string, key: string): Promise<boolean> {
  return (await run(storeName, 'readwrite', (store) => store.delete(key))).ok
}

export async function waiting<T extends Queued>(storeName: string): Promise<T[]> {
  const rows = await run<T[]>(storeName, 'readonly', (store) => store.getAll() as IDBRequest<T[]>)
  return (rows.ok ? rows.value : [])
    .map((row) => ({ ...row, owner: ownerOf(storeName, row) }))
    .filter((row) => isMine(row) && (row.owner !== undefined || storeName !== HERE))
    .sort((a, b) => a.at - b.at)
}
