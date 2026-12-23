import { nomDelPais } from '@/features/event/paisos'
import type { Sexe, TipusDocument } from '@/features/event/viatger'

/**
 * El CSV per a l'allotjament, sempre en català. Per a l'Excel d'aquí: `;`, BOM UTF-8 i CRLF. Les
 * cel·les que comencen per `=`, `+`, `-`, `@`, tabulador o retorn porten un apòstrof (injecció de
 * fórmules, OWASP).
 */

export interface DadesViatger {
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

const CAPCALERES = [
  'Nom',
  'Primer cognom',
  'Segon cognom',
  'Sexe',
  'Tipus de document',
  'Número de document',
  'Número de suport',
  'Nacionalitat',
  'Data de naixement',
  'Adreça',
  'Localitat',
  'País',
  "Telèfon d'emergència",
] as const

const SEXE: Readonly<Record<Sexe, string>> = { dona: 'Dona', home: 'Home', altre: 'Altre' }

const DOCUMENT: Readonly<Record<TipusDocument, string>> = {
  dni: 'DNI',
  nie: 'NIE',
  passaport: 'Passaport',
  id_ue: "Document d'identitat de la UE",
}

const BOM = '\uFEFF'
const SEP = ';'
const EOL = '\r\n'

/** `YYYY-MM-DD` → `DD/MM/YYYY`, que és com s'escriu una data aquí. */
function dataDMA(iso: string): string {
  const [any, mes, dia] = iso.split('-')
  return `${dia ?? ''}/${mes ?? ''}/${any ?? ''}`
}

/** Una cel·la, desarmada i entre cometes si cal. */
export function cella(valor: string): string {
  const desarmat = /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor
  return /[";\r\n]/.test(desarmat) || desarmat !== desarmat.trim()
    ? `"${desarmat.replace(/"/g, '""')}"`
    : desarmat
}

export function csvViatgers(files: readonly DadesViatger[]): string {
  const linies = files.map((f) =>
    [
      f.nom,
      f.cognom1,
      f.cognom2 ?? '',
      SEXE[f.sexe],
      DOCUMENT[f.tipus_document],
      f.numero_document,
      f.numero_suport ?? '',
      nomDelPais(f.nacionalitat, 'ca'),
      dataDMA(f.data_naixement),
      f.adreca,
      f.localitat,
      nomDelPais(f.pais, 'ca'),
      f.telefon_emergencia,
    ]
      .map(cella)
      .join(SEP),
  )
  return BOM + [CAPCALERES.map(cella).join(SEP), ...linies].join(EOL) + EOL
}
