/**
 * Els blancs d'una nota, els mateixos que `private.nota_neta` (migració 77). `trim()` en deixa
 * passar alguns (U+001C–U+001F, U+0085, U+200B) i la base els refusa. Ho vigilen
 * `tests/nota-neta-i-la-base.test.ts` i `tests/rls/junta_ajust.test.ts`.
 */

/** Els blancs, per trams de punts de codi, en hexadecimal perquè es puguin llegir. */
export const BLANCS: readonly (readonly [number, number])[] = [
  [0x0009, 0x000d], // tabulador, salt de línia, tabulador vertical, salt de pàgina i retorn
  [0x001c, 0x001f], // separadors de fitxer, grup, registre i unitat — `trim()` no els veu
  [0x0020, 0x0020], // l'espai
  [0x0085, 0x0085], // el salt de línia dels terminals — `trim()` no el veu
  [0x00a0, 0x00a0], // l'espai dur, el que queda enganxat en copiar d'un processador de textos
  [0x1680, 0x1680], // l'espai d'ogham
  [0x2000, 0x200b], // de l'espai de quadratí a l'espai d'amplada zero — `trim()` no veu l'últim
  [0x2028, 0x2029], // els separadors de línia i de paràgraf
  [0x202f, 0x202f], // l'espai estret dur
  [0x205f, 0x205f], // l'espai matemàtic mitjà
  [0x3000, 0x3000], // l'espai ideogràfic
  [0xfeff, 0xfeff], // la marca d'ordre de bytes
]

/** Un tram, tal com s'escriu dins d'una classe de caràcters. */
function tram([des, fins]: readonly [number, number]): string {
  const inici = String.fromCodePoint(des)
  return des === fins ? inici : `${inici}-${String.fromCodePoint(fins)}`
}

/** Un sol patró, com a la migració. */
const CLASSE = BLANCS.map(tram).join('')
const ELS_EXTREMS = new RegExp(`^[${CLASSE}]+|[${CLASSE}]+$`, 'g')

/** La nota com la desarà la base; `''` si no en queda res. */
export function notaNeta(text: string): string {
  return text.replace(ELS_EXTREMS, '')
}
