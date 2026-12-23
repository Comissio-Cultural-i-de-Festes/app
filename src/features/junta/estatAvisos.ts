import type { AvisCompte } from './avisosApi'

/**
 * L'escaló de cadascú segons els sis números de `point_values` (migració 84). Mana l'escaló més alt
 * assolit, encara que els llindars no vagin en ordre. Zero o fila que falta l'apaga. «Expulsió»
 * només marca la fitxa.
 */

export type EstatAvis = 'ok' | 'avis' | 'risc' | 'expulsio'

/** De menys a més greu. L'ordre en què es pinten i en què es compten. */
export const ESTATS: readonly EstatAvis[] = ['ok', 'avis', 'risc', 'expulsio']

export type Gravetat = 1 | 2 | 3

export type Pesos = Readonly<Record<Gravetat, number>>

export interface Llindars {
  readonly avis: number
  readonly risc: number
  readonly expulsio: number
}

export interface Normativa {
  readonly pesos: Pesos
  readonly llindars: Llindars
}

/** Claus senceres, com a `avisTipus.ts`. `ok` no té «què fer». */
const CLAUS_ESTAT: Readonly<Record<EstatAvis, string>> = {
  ok: 'avisos.estat.ok',
  avis: 'avisos.estat.avis',
  risc: 'avisos.estat.risc',
  expulsio: 'avisos.estat.expulsio',
}

const CLAUS_QUE_FER_ESTAT: Readonly<Record<Exclude<EstatAvis, 'ok'>, string>> = {
  avis: 'avisos.queFer.estat.avis',
  risc: 'avisos.queFer.estat.risc',
  expulsio: 'avisos.queFer.estat.expulsio',
}

export function clauEstat(estat: EstatAvis): string {
  return CLAUS_ESTAT[estat]
}

export function clauQueFerEstat(estat: EstatAvis): string | null {
  return estat === 'ok' ? null : CLAUS_QUE_FER_ESTAT[estat]
}

/** Zero vol dir apagat: un escaló que no existeix, o un pes que no suma. */
export const APAGAT = 0

const CLAUS_PES: Readonly<Record<Gravetat, string>> = {
  1: 'pes_lleu',
  2: 'pes_greu',
  3: 'pes_molt_greu',
}

/** Les sis files de la normativa, d'entre totes les del barem. */
export function llegeixNormativa(
  values:
    readonly { readonly mena: string; readonly clau: string; readonly punts: number }[] | undefined,
): Normativa {
  const de = (clau: string): number =>
    values?.find((v) => v.mena === 'avisos' && v.clau === clau)?.punts ?? APAGAT

  return {
    pesos: { 1: de(CLAUS_PES[1]), 2: de(CLAUS_PES[2]), 3: de(CLAUS_PES[3]) },
    llindars: {
      avis: de('llindar_avis'),
      risc: de('llindar_risc'),
      expulsio: de('llindar_expulsio'),
    },
  }
}

/** El pes d'una gravetat. Fora de l'1-3 no pesa. */
export function pesDe(gravetat: number, pesos: Pesos): number {
  return gravetat === 1 || gravetat === 2 || gravetat === 3 ? pesos[gravetat] : 0
}

/** `>=`: «avís 2» vol dir que amb dos ja hi és. `undefined` és `ok`. */
export function estatDe(
  compte: Pick<AvisCompte, 'pes'> | undefined,
  llindars: Llindars,
): EstatAvis {
  const pes = compte?.pes ?? 0
  const arriba = (llindar: number) => llindar > APAGAT && pes >= llindar

  if (arriba(llindars.expulsio)) return 'expulsio'
  if (arriba(llindars.risc)) return 'risc'
  if (arriba(llindars.avis)) return 'avis'
  return 'ok'
}

/** Quanta gent hi ha a cada escaló. Els `ok` no hi són. */
export function quantsPerEstat(
  comptes: ReadonlyMap<string, Pick<AvisCompte, 'pes'>>,
  llindars: Llindars,
): Readonly<Record<Exclude<EstatAvis, 'ok'>, number>> {
  const out = { avis: 0, risc: 0, expulsio: 0 }
  for (const compte of comptes.values()) {
    const estat = estatDe(compte, llindars)
    if (estat !== 'ok') out[estat] += 1
  }
  return out
}

/** L'escaló nou amb un avís més, o `null` si no canvia. Per a la confirmació. */
export function escaloNou(
  pesAra: number,
  gravetat: number,
  normativa: Normativa,
): EstatAvis | null {
  const abans = estatDe({ pes: pesAra }, normativa.llindars)
  const despres = estatDe({ pes: pesAra + pesDe(gravetat, normativa.pesos) }, normativa.llindars)
  return despres === abans ? null : despres
}

/**
 * Proposat, validat, rebutjat (tancat abans de validar, sense haver restat res) o retirat
 * (migració 93).
 */
export type FaseAvis = 'proposat' | 'validat' | 'rebutjat' | 'retirat'

export function faseDe(avis: {
  readonly validat_at: string | null
  readonly retirat_at: string | null
}): FaseAvis {
  if (avis.retirat_at !== null) return avis.validat_at === null ? 'rebutjat' : 'retirat'
  return avis.validat_at === null ? 'proposat' : 'validat'
}

export interface AccionsAvis {
  readonly valida: boolean
  readonly rebutja: boolean
  readonly retira: boolean
  readonly mesura: boolean
}

/**
 * Els botons de qui mira un avís, com a la base: qui el rep no hi pot fer res i qui l'ha proposat
 * no el pot validar, però sí rebutjar.
 */
export function accionsSobre(
  avis: {
    readonly user_id: string
    readonly created_by: string | null
    readonly validat_at: string | null
    readonly retirat_at: string | null
  },
  jo: string,
): AccionsAvis {
  if (avis.user_id === jo) return { valida: false, rebutja: false, retira: false, mesura: false }

  const fase = faseDe(avis)
  return {
    valida: fase === 'proposat' && avis.created_by !== jo,
    rebutja: fase === 'proposat',
    retira: fase === 'validat',
    mesura: true,
  }
}
