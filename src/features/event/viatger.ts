import { endOfEvent } from '@/lib/eventEnd'
import type { AttendanceState } from '@/lib/model'

/**
 * Les mateixes regles que els CHECK de la migració 90, per dir quin camp falla abans d'enviar. Es
 * treuen els separadors, però no es corregeix res.
 */

/** Set dies després del final de l'estada. La migració 90 en diu el mateix. */
export const RETENCIO_DIES = 7

export const TIPUS_DOCUMENT = ['dni', 'nie', 'passaport', 'id_ue'] as const
export type TipusDocument = (typeof TIPUS_DOCUMENT)[number]

export const SEXES = ['dona', 'home', 'altre'] as const
export type Sexe = (typeof SEXES)[number]

export const MAX_NOM = 80
export const MAX_ADRECA = 160
export const MAX_LOCALITAT = 80

/** El que la persona escriu al formulari, tal com ho escriu. */
export interface EsborranyViatger {
  readonly nom: string
  readonly cognom1: string
  readonly cognom2: string
  readonly sexe: Sexe | ''
  readonly tipus_document: TipusDocument | ''
  readonly numero_document: string
  readonly numero_suport: string
  readonly nacionalitat: string
  /** `YYYY-MM-DD`, el valor d'un `<input type="date">`. */
  readonly data_naixement: string
  readonly adreca: string
  readonly localitat: string
  readonly pais: string
  readonly telefon_emergencia: string
}

/** El que la base rep: net, normalitzat i amb `null` on no hi ha res. */
export interface FilaViatger {
  readonly nom: string
  readonly cognom1: string
  readonly cognom2: string | null
  readonly sexe: Sexe
  readonly tipus_document: TipusDocument
  readonly numero_document: string
  readonly numero_suport: string | null
  readonly nacionalitat: string
  readonly data_naixement: string
  readonly adreca: string
  readonly localitat: string
  readonly pais: string
  readonly telefon_emergencia: string
}

export type CampViatger = keyof EsborranyViatger

export const BUIT: EsborranyViatger = {
  nom: '',
  cognom1: '',
  cognom2: '',
  sexe: '',
  tipus_document: '',
  numero_document: '',
  numero_suport: '',
  nacionalitat: '',
  data_naixement: '',
  adreca: '',
  localitat: '',
  pais: '',
  telefon_emergencia: '',
}

/**
 * Els mateixos blancs que `private.nota_neta` (migració 77): si en quedés un, la base refusaria el
 * camp.
 */
export function netejaText(text: string): string {
  return text
    .replace(/[\s\u200B]+/g, ' ')
    .replace(/\p{Cc}/gu, '')
    .replace(/^ | $/g, '')
}

/** Majúscules, sense espais, guions ni punts: «1234-5678 z» → «12345678Z». */
export function normalitzaDocument(text: string): string {
  return text.toUpperCase().replace(/[\s.\-/]/g, '')
}

/** Només dígits i el `+`. El `00` passa a `+`, perquè l'Excel es menja els zeros. */
export function normalitzaTelefon(text: string): string {
  const net = text.trim()
  const digits = net.replace(/\D/g, '')
  if (net.startsWith('+')) return `+${digits}`
  return digits.startsWith('00') ? `+${digits.slice(2)}` : digits
}

const LLETRES = 'TRWAGMYFPDXBNJZSQVHLCKE'

function lletraBona(numero: string): boolean {
  return LLETRES[Number(numero.slice(0, -1)) % 23] === numero.slice(-1)
}

/** Al DNI i al NIE es comprova la lletra de control. Espera el número normalitzat. */
export function numeroDocumentValid(tipus: TipusDocument, numero: string): boolean {
  if (tipus === 'dni') return /^[0-9]{8}[A-Z]$/.test(numero) && lletraBona(numero)
  if (tipus === 'nie') {
    if (!/^[XYZ][0-9]{7}[A-Z]$/.test(numero)) return false
    return lletraBona(String('XYZ'.indexOf(numero.charAt(0))) + numero.slice(1))
  }
  return /^[A-Z0-9]{3,20}$/.test(numero)
}

/** Només el DNI i el NIE porten número de suport. */
export function portaSuport(tipus: TipusDocument | ''): boolean {
  return tipus === 'dni' || tipus === 'nie'
}

const SUPORT = /^[A-Z0-9]{6,20}$/
const TELEFON = /^\+?[0-9]{9,15}$/
const PAIS = /^[A-Z]{2}$/
const DATA = /^\d{4}-\d{2}-\d{2}$/

export type Lectura =
  | { readonly ok: true; readonly fila: FilaViatger }
  | { readonly ok: false; readonly problemes: ReadonlySet<CampViatger> }

/** Torna la fila que la base acceptarà o els camps que fallen. `avui` és `YYYY-MM-DD`. */
export function llegeixViatger(e: EsborranyViatger, avui: string): Lectura {
  const problemes = new Set<CampViatger>()

  const nom = netejaText(e.nom)
  const cognom1 = netejaText(e.cognom1)
  const cognom2 = netejaText(e.cognom2)
  const adreca = netejaText(e.adreca)
  const localitat = netejaText(e.localitat)
  const numero = normalitzaDocument(e.numero_document)
  const suport = normalitzaDocument(e.numero_suport)
  const telefon = normalitzaTelefon(e.telefon_emergencia)

  if (nom === '' || nom.length > MAX_NOM) problemes.add('nom')
  if (cognom1 === '' || cognom1.length > MAX_NOM) problemes.add('cognom1')
  if (cognom2.length > MAX_NOM) problemes.add('cognom2')
  if (e.sexe === '') problemes.add('sexe')
  if (e.tipus_document === '') {
    problemes.add('tipus_document')
  } else {
    if (!numeroDocumentValid(e.tipus_document, numero)) problemes.add('numero_document')
    if (portaSuport(e.tipus_document) && !SUPORT.test(suport)) problemes.add('numero_suport')
  }
  if (!PAIS.test(e.nacionalitat)) problemes.add('nacionalitat')
  if (!DATA.test(e.data_naixement) || e.data_naixement < '1900-01-01' || e.data_naixement > avui) {
    problemes.add('data_naixement')
  }
  if (adreca === '' || adreca.length > MAX_ADRECA) problemes.add('adreca')
  if (localitat === '' || localitat.length > MAX_LOCALITAT) problemes.add('localitat')
  if (!PAIS.test(e.pais)) problemes.add('pais')
  if (!TELEFON.test(telefon)) problemes.add('telefon_emergencia')

  if (problemes.size > 0 || e.sexe === '' || e.tipus_document === '') {
    return { ok: false, problemes }
  }

  return {
    ok: true,
    fila: {
      nom,
      cognom1,
      cognom2: cognom2 === '' ? null : cognom2,
      sexe: e.sexe,
      tipus_document: e.tipus_document,
      numero_document: numero,
      numero_suport: portaSuport(e.tipus_document) ? suport : null,
      nacionalitat: e.nacionalitat,
      data_naixement: e.data_naixement,
      adreca,
      localitat,
      pais: e.pais,
      telefon_emergencia: telefon,
    },
  }
}

/** Una fila desada, de tornada al formulari per editar-la. */
export function esborranyDe(fila: FilaViatger): EsborranyViatger {
  return {
    ...fila,
    cognom2: fila.cognom2 ?? '',
    numero_suport: fila.numero_suport ?? '',
  }
}

/**
 * Qui hi va, per al registre. La mateixa llista que `private.esta_apuntat`:
 * qui té plaça, qui espera, qui l'ha demanada i qui ja és dins.
 */
export function esApuntat(estado: AttendanceState | null): boolean {
  return estado === 'si' || estado === 'espera' || estado === 'sollicitat' || estado === 'asistio'
}

/**
 * Quan s'esborren: set dies després del final de l'estada, amb la regla de
 * final de `eventEnd.ts`, que és la que també fa servir la base.
 */
export function esborrenEl(startsAt: string, endsAt: string | null): Date {
  return new Date(endOfEvent(startsAt, endsAt) + RETENCIO_DIES * 24 * 3_600_000)
}
