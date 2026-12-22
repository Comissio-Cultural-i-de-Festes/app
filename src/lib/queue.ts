/**
 * Els escaneigs que encara no han arribat al servidor.
 *
 * Una porta és el pitjor lloc del món per al senyal d'un telèfon: un soterrani,
 * dos-cents persones, i les dades de tothom alhora. L'escàner no pot esperar un
 * viatge d'anada i tornada abans de deixar passar la següent persona, així que
 * un escaneig s'escriu aquí primer i s'envia després.
 *
 * IndexedDB i no localStorage: localStorage és síncron, així que cada escriptura
 * bloqueja el fotograma en què la càmera està dibuixant, i Safari el buida sota
 * pressió de memòria sense avisar. Això sobreviu a que l'app es tanqui, que és
 * el cas que importa: la cua no val res si mor amb la pestanya.
 *
 * Cada entrada porta un `client_request_id` generat una vegada, en el moment de
 * l'escaneig, i mai no es regenera. `check_in` és idempotent sobre aquest id, així
 * que reenviar la cua dues vegades atorga punts una vegada. Aquesta garantia viu
 * a la base de dades; la feina d'aquest fitxer és no perdre l'id.
 */

const DB_NAME = 'comi'
const DB_VERSION = 4

/**
 * Quatre cues, una base de dades.
 *
 * La de l'escàner és la que importa i la que tot això es va escriure per a ella.
 * Les altres comparteixen la maquinària perquè la forma és idèntica —escriu-ho,
 * intenta enviar-ho, esborra-ho quan arriba—, i una segona IndexedDB amb el seu
 * propi protocol d'obertura seria el mateix codi dos cops.
 */
export const SCANS = 'checkin-queue'
export const IDEAS = 'idea-queue'
export const HERE = 'here-queue'
export const PROVES = 'gimcana-queue'

/**
 * De qui és la feina que espera.
 *
 * UN MÒBIL DE L'ASSOCIACIÓ PASSA DE MÀ EN MÀ, i el que hi ha a les cues
 * s'atribueix a `auth.uid()` quan arriba al servidor: un fitxatge per ubicació
 * que surt amb la sessió d'algú altre fitxa algú altre. «Tanca la sessió» les
 * buidava per això, però una sessió també s'acaba sola —el refresc que caduca,
 * una altra pestanya—, i per aquell camí la cua es quedava i sortia a nom de
 * qui entrés després.
 *
 * Ara cada fila porta qui l'ha feta, i es llegeixen i s'envien només les de la
 * sessió d'ara. Les altres no s'esborren: esperen que torni el seu amo, que és
 * millor que perdre-li la nit, fins que passen `STALE_MS`.
 *
 * La de l'escàner és l'excepció: cada fila diu a qui es fitxa, i li val la sessió
 * de qualsevol de la junta. Un soci no les envia, i es queden on són.
 *
 * Les que no porten amo són d'abans d'això. Les idees ja deien de qui eren; un
 * fitxatge per ubicació no, i enviar-lo podria fitxar algú que no hi era.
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
 * Si aquesta fila és de la sessió que hi ha ara.
 *
 * Els buidatges ho tornen a mirar abans de cada enviament i no només en llegir:
 * entre la primera fila i la segona hi pot haver vuit segons, i en vuit segons
 * la sessió pot haver canviat de persona.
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

/**
 * Per què un escaneig encara és al telèfon malgrat que res no l'enviarà.
 *
 * Són totes dues una persona que ha entrat per la porta fiant-se de «desat», i
 * la targeta de la qual ningú no va veure perquè va ser contestada una hora més
 * tard per un flush. Es guarden en lloc d'eliminar-se, perquè la junta els pugui
 * veure i decidir.
 */
export type Held =
  /**
   * El servidor ha llançat un error sobre l'escaneig mateix, amb aquest SQLSTATE:
   * un token que no és un uuid, una petició que porta alhora un QR i un nom.
   * Tornar-lo a enviar obté la mateixa resposta, i al davant de la cua bloquejaria
   * cada escaneig que hi ha darrere.
   */
  | { readonly kind: 'refused'; readonly code: string }
  /**
   * Ha arribat, i la resposta demana que algú actuï: no és soci, no està actiu,
   * ha entrat sense estar apuntat. L'estat i el nom, quan el servidor n'ha donat
   * un, són el que la junta necessita per trobar la persona.
   */
  | {
      readonly kind: 'answered'
      readonly status: string
      readonly nombre: string | null
      readonly estat?: string
    }

/**
 * Quant de temps pot tardar a obrir-se la base de dades abans que es digui a
 * qui ho demana que no s'ha pogut.
 *
 * L'obertura és un protocol de salutació sense termini propi, i Safari ha
 * enviat versions on senzillament no contesta mai. Tot aquí espera per ella,
 * així que sense un límit un escaneig es quedaria per sempre a `enqueue` i ni
 * tan sols provaria la xarxa. Tres segons és molt més que una obertura sana,
 * que triga mil·lisegons; una resposta tardana no es perd, perquè igualment
 * s'adopta.
 *
 * Només cobreix l'obertura i res més. Una lectura o una escriptura sobre una
 * connexió que ja és oberta no té límit aquí; mai no s'ha vist que es penjin, i
 * fer timeout a una escriptura que després es confirma diria «no desat» d'una
 * cosa que sí ho estava.
 */
export const OPEN_DEADLINE_MS = 3_000

/**
 * La connexió, un cop n'hi ha una. No l'intent d'obtenir-la.
 *
 * ABANS ERA LA PROMESA, AMB ELS ERRORS INCLOSOS. La primera obertura es
 * guardava durant tota la vida de la pàgina, així que una que fallava o estava
 * bloquejada —el dia que surt una versió amb una pestanya antiga encara
 * oberta— deixava cada crida posterior resolent-se amb res, i `enqueue`
 * tornava com si hagués escrit. El mòbil de la porta deia «a la cua» d'escaneigs
 * que no eren enlloc. Ara només es guarda una connexió que funciona; un error
 * s'informa a qui ha fet la crida, i la següent ho torna a provar.
 */
let connection: IDBDatabase | null = null
/** Un intent a la vegada, compartit per qui ho demani mentre corre. */
let opening: Promise<IDBDatabase | null> | null = null
/**
 * Una obertura que encara està pendent després que a qui l'ha cridat se li
 * hagi dit que no: bloquejada per una altra pestanya amb una versió més
 * antiga, o passat `OPEN_DEADLINE_MS`.
 *
 * Els navegadors executen les obertures a una mateixa base de dades per ordre
 * d'arribada, així que una segona obertura només faria cua darrere de l'altra i
 * respondria no més tard que ella. Les crides es reben de seguida amb un no.
 * No s'abandona: si arriba a reeixir, s'adopta, i `onReconnect` ho diu.
 *
 * Un temps i no un senyal, perquè els dos casos no acaben igual. Una obertura
 * bloquejada espera que passi alguna cosa —que l'altra pestanya es tanqui— i
 * es manté fins que això passa. Una que ha superat el termini pot no estar
 * esperant res, així que després de `STALLED_RETRY_MS` la següent crida pot
 * provar una vegada més: una obertura nova és barata, i l'alternativa és un
 * mòbil de porta que no pot desar fins que algú el recarrega.
 */
let heldBackUntil = 0

/** Quant temps després d'una obertura encallada pot tornar a provar la crida. */
export const STALLED_RETRY_MS = 30_000

const reconnected = new Set<() => void>()

/**
 * Es crida quan la cua torna a ser utilitzable després d'haver dit a algú que
 * no ho era.
 *
 * Per a les pantalles que diuen «aquest mòbil no pot tenir cua»: aquesta línia
 * es quedaria a la pantalla fins que alguna altra cosa fes que tornessin a
 * preguntar.
 */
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
    // Navegació privada a iOS, un emmagatzematge bloquejat per configuració, o un
    // navegador que simplement ho refusa. Una porta sense cua encara funciona,
    // un escaneig cada vegada, i això és un resultat molt millor que una
    // pantalla que no es carrega.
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
      // S'ha dit que no mentre això estava pendent —aquesta crida o qualsevol
      // altra— i les pantalles que ho diuen han d'assabentar-se que s'ha acabat.
      const toldNo = heldBackUntil !== 0
      heldBackUntil = 0
      const db = adopt(request.result)
      settle(db)
      if (toldNo) for (const listener of reconnected) listener()
    }
    request.onerror = () => {
      heldBackUntil = 0
      // Aquest codi de pestanya és més antic que la base de dades: una altra
      // pestanya ja l'ha actualitzada. Totes les versions fins ara només afegeixen
      // magatzems, així que la base de dades més nova té tots els que aquest codi
      // coneix, i obrir-la a la versió que tingui manté una pestanya antiga desant
      // en lloc de fallar fins a recarregar. Una versió que un dia n'elimini un
      // fallarà a `transaction()`, i `run` ho informa com a no desat.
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
  // Versió 3: fitxar pel lloc on ets. Una masia als Pirineus amb cent mòbils
  // sobre una sola cel·la és exactament el cas per al qual existeix aquest
  // magatzem.
  if (!db.objectStoreNames.contains(HERE)) {
    db.createObjectStore(HERE, { keyPath: 'id' })
  }
  // Versió 4: la gimcana. Aquest magatzem guarda un Blob, cosa que les altres
  // tres no fan: una fotografia és el punt de cada prova, i una cua que guardés
  // el peu de foto i tirés la imatge seria pitjor que no tenir cua. Quinze
  // d'elles són desenes de megabytes a IndexedDB, i aquest és el preu de «sense
  // cobertura també funciona».
  if (!db.objectStoreNames.contains(PROVES)) {
    db.createObjectStore(PROVES, { keyPath: 'id' })
  }
}

/**
 * Es queda amb una connexió, i la deixa anar quan algú la necessita.
 *
 * `versionchange` és una pestanya més nova que demana actualitzar. Si aquí no
 * es tanca, aquella pestanya queda bloquejada mentre aquesta estigui oberta
 * —que en un mòbil vol dir fins que algú la fa lliscar fora de la pantalla— i
 * és la pestanya més nova, la que té les correccions, la que no pot desar.
 * Tancar no costa res a aquesta pestanya: la següent crida torna a obrir, a la
 * versió més nova (vegeu `connect`).
 *
 * `close` és el navegador que la deixa anar sense que li ho demanin: l'espai
 * d'emmagatzematge buidat sota pressió, que fa Safari. Oblidar-la és el que fa
 * que la següent crida torni a obrir en lloc de fallar sobre una connexió morta.
 */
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

/**
 * Una petició, contestada quan la seva transacció s'ha confirmat.
 *
 * No quan la petició té èxit: una escriptura pot reeixir i la transacció
 * igualment avortar després —un disc ple es comunica en el moment de
 * confirmar—, i «desat» ha de voler dir que és al disc.
 */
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
          // Una connexió que el navegador ha tancat sense avisar. La següent crida reobre;
          // tancar-la primer és el que evita que aquesta reobertura quedi bloquejada
          // per la mateixa connexió si resulta que encara és viva.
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

/**
 * No s'ha pogut escriure, i tampoc no ha arribat.
 *
 * Totes les cues aquí prometen el mateix —premut sense senyal, s'envia sol més
 * tard— i aquest és el cas en què la promesa és falsa. Una pantalla que ho
 * detecta ho diu i no diu «desat». El llancen les crides, no aquí: només elles
 * saben si la xarxa ho ha rebut igualment.
 */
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

/**
 * Si la cua es pot escriure, sense escriure res.
 *
 * Per a una pantalla que vol avisar abans que importi: una porta sense senyal i
 * sense cua no deixa entrar ningú des del mòbil, i la junta ho ha de saber
 * abans que hi hagi la primera persona plantada allà, no després.
 */
export async function usable(): Promise<boolean> {
  return (await open()) !== null
}

/**
 * Escriu un escaneig. Cert només quan ja és al disc.
 *
 * La resposta és el que importa. `check_in` es pot enviar tant si això ha
 * funcionat com si no, així que un resultat fals aquí no atura l'escaneig; el
 * que atura és que la pantalla digui «a la cua» d'una cosa que cap enviament no
 * trobarà mai.
 */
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

/**
 * Quantes files de la sessió d'ara esperen en una cua.
 *
 * Per defecte la de l'escàner, que és qui la va demanar primer. Es llegeixen
 * les files i no el recompte del magatzem, perquè n'hi pot haver d'un altre
 * compte i «2 pendents» que no són teus no els pots arreglar.
 */
export async function count(storeName: string = SCANS): Promise<number> {
  return (await waiting(storeName)).length
}

/**
 * Un intent fallit més, només si l'entrada encara hi és.
 *
 * ABANS ERA UN `put` SENSE MIRAR, i això reviu entrades. Qui envia té la fila
 * a la mà des d'abans d'enviar; si mentrestant algú l'ha treta —«Desfés» a la
 * porta, que la treu i fa enrere el fitxatge al servidor—, el `put` del
 * fracàs la tornava a escriure, i el buidatge següent fitxava la persona de
 * nou, amb punts, amb la pantalla dient «fet enrere».
 *
 * Llegir i escriure dins de la mateixa transacció és el que ho fa segur: les
 * transaccions d'escriptura sobre un mateix magatzem no s'encavalquen, així
 * que entre el `get` i el `put` no hi cap cap `delete`.
 */
export async function bumpTries(scan: QueuedScan): Promise<void> {
  await retryLater(SCANS, scan.clientRequestId)
}

/** El mateix per a qualsevol cua: un intent més, i mai una fila que ja no hi és. */
export async function retryLater(storeName: string, key: string): Promise<void> {
  await change<Queued>(storeName, key, (row) => ({ ...row, tries: row.tries + 1 }))
}

/**
 * Aparta una entrada que ja no s'ha d'enviar, o la hi torna.
 *
 * Amb la mateixa precaució que `bumpTries`: si mentrestant algú l'ha treta, no
 * es torna a escriure. `null` treu la marca, i l'entrada torna a sortir amb el
 * buidatge següent.
 */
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
 * Treu de les quatre cues el que hi ha de la sessió que es tanca.
 *
 * Qui tanca la sessió ho fa sabent-ho: el perfil li compta el que hi té pendent
 * i li ho pregunta abans. El que hi hagi d'un altre compte no es toca, perquè
 * aquí no se li ha preguntat a ningú (`Owned`).
 *
 * La de l'escàner també, encara que porti a qui es fitxa: una sola regla —una
 * cua és de la sessió que la va fer— s'entén i es pot comprovar, i quatre
 * excepcions no.
 *
 * `de` es diu quan la sessió ja no hi és i `owner` ja no és de ningú.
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

// ── els mateixos tres verbs, per a qualsevol altre magatzem ──────────────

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
