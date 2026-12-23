/**
 * A la base va el codi ISO 3166-1 alfa-2 i el nom el dona `Intl.DisplayNames`. Els codis són aquí
 * perquè `Intl` no els llista.
 */

const CODIS = (
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ ' +
  'BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ ' +
  'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ ' +
  'DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR ' +
  'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY ' +
  'HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' +
  'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY ' +
  'MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ ' +
  'NA NC NE NF NG NI NL NO NP NR NU NZ OM ' +
  'PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW ' +
  'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ ' +
  'TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ ' +
  'VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'
).split(' ')

export const CODIS_PAIS: readonly string[] = CODIS

/** Si el navegador no sap el nom, es mostra el codi. */
export function nomDelPais(codi: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(codi) ?? codi
  } catch {
    return codi
  }
}

export interface Pais {
  readonly codi: string
  readonly nom: string
}

/** Per ordre alfabètic, amb Espanya al davant. */
export function paisosOrdenats(locale: string): Pais[] {
  const collator = new Intl.Collator(locale)
  const tots = CODIS.map((codi) => ({ codi, nom: nomDelPais(codi, locale) })).sort((a, b) =>
    collator.compare(a.nom, b.nom),
  )
  const primer = tots.find((p) => p.codi === 'ES')
  return primer === undefined ? tots : [primer, ...tots.filter((p) => p.codi !== 'ES')]
}
