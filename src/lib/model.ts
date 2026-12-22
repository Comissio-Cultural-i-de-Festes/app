/**
 * Les poques enumeracions que la base de dades fa complir amb restriccions
 * CHECK, reflectides aquí perquè les pantalles les puguin tractar de manera
 * exhaustiva.
 *
 * Són codis, mai etiquetes. `escola` és 'politecnica', i el que llegeix un soci
 * és una clau de traducció: les escoles tenen noms oficials llargs, són
 * diferents en cada idioma, i la universitat en renomenarà una abans que
 * aquesta app es retiri.
 */

export const ESCOLES = ['politecnica', 'empresa', 'salut'] as const
export type Escola = (typeof ESCOLES)[number]

/**
 * El quart va arribar amb la migració 48.
 *
 * Una reunió no és una festa amb un interruptor posat —no té places, ni preu,
 * ni portada, ni cotxes, i el que demana no és «hi vens?» sinó «hi pots
 * ser?»— i per això és un valor de `tipo` i no un booleà més, a diferència de
 * `cal_confirmacio` i `te_cotxes`.
 */
export type EventType = 'fiesta' | 'casa_rural' | 'actividad' | 'reunio'

/**
 * Qui ha de venir a una reunió.
 *
 * Només vol dir alguna cosa amb `tipo = 'reunio'`: `admin_save_event` refusa
 * una festa d'àmbit junta. `junta` no surt a l'Inici de ningú, i això ho
 * filtra `events_select_member` i no cap `if` d'aquí.
 */
export type Abast = 'comi' | 'junta'

/**
 * Els vuit estats que `attendances.estado` pot tenir de debò.
 *
 * `sollicitat` i `rebutjat` van arribar amb la migració 27 —els esdeveniments
 * que la junta ha d'aprovar— i aquest tipus es va quedar amb sis. La pantalla
 * de l'esdeveniment els comparava igualment, i només compilava perquè allà el
 * camp estava declarat `string`: el compilador no podia dir que faltaven.
 * L'ordre és el del CHECK de la base.
 */
export type AttendanceState =
  'si' | 'potser' | 'no' | 'espera' | 'asistio' | 'cancelado' | 'sollicitat' | 'rebutjat'

/**
 * Qui pot fer què. `owner` és infraestructura i res més: un admin pot nomenar
 * altres admins, així que un comitè pot passar el relleu al juny sense
 * necessitar ningú que sàpiga què és una base de dades.
 */
export type MemberRole = 'member' | 'admin' | 'owner'

/** Les tres respostes que un soci pot donar. La resta les posen la porta o la junta. */
export const ANSWERS = ['si', 'potser', 'no'] as const
export type Answer = (typeof ANSWERS)[number]
