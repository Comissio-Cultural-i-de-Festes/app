import { DbError } from './db'
import { NotSaved } from './queue'
import { UnreadableImage } from './storage'

/**
 * Els refusos que es diuen pel seu nom.
 *
 * TOT UN GRAPAT DE REFUSOS COMPARTEIXEN UN SOL CODI. Les migracions aixequen
 * 22023 cinquanta-quatre vegades i volen dir coses ben diferents: «aquesta
 * persona no és de l'associació», «punts fora de rang», «sostre de punts del
 * curs». La branca de la classe 22 els dóna a tots la mateixa frase —«No ha
 * sortit bé. Torna-ho a provar d'aquí un moment»— i per als que tenen remei
 * aquell consell és fals: tornar-hi torna a passar pel mateix sostre.
 *
 * Canviar-los el codi no era una opció: el SQLSTATE d'una RPC és part del seu
 * contracte i tres fitxers de proves l'asseguren. El que fa la migració 81 és
 * posar-hi un token al camp HINT, que era buit a tot el repositori, i aquí hi
 * ha la taula que el tradueix. Un refús sense token continua avall i es
 * classifica pel codi, com sempre.
 *
 * NO ES MIRA EL MISSATGE. També arriba, i també distingiria els casos, però és
 * prosa catalana escrita dins d'una migració: es reescriu el dia que algú la
 * troba poc clara, i aquell dia la pantalla tornaria a dir «torna-ho a provar»
 * sense que res es posés vermell.
 */
const HINTS: Readonly<Record<string, string>> = {
  // Migració 95: el camí de la foto d'una prova no és el que fa el client, o
  // la foto no és al bucket. Tornar-ho a provar envia el mateix camí; tornar
  // a triar la foto la puja de nou.
  prova_foto: 'errors.provaFoto',
  avis_sostre: 'errors.avisSostre',
  avis_fora_del_curs: 'errors.avisForaDelCurs',
  // Migració 93. Els dos primers són 42501, com «nomes junta», i diuen coses
  // diferents: no et pots tocar un avís teu, i no pots validar el que has
  // proposat. Després, que algú altre de la junta ja l'ha validat o rebutjat, i
  // que un proposat es rebutja i no es retira.
  avis_propi: 'errors.avisPropi',
  avis_validacio_propia: 'errors.avisValidacioPropia',
  avis_ja_resolt: 'errors.avisJaResolt',
  avis_proposat: 'errors.avisProposat',
  // El disparador de les dades de viatger (migració 90): diu el camp i no el
  // valor, perquè el valor no acabi als logs de Postgres.
  viatger_invalid: 'errors.viatgerInvalid',
}

/**
 * Quina frase rep una fallada.
 *
 * Els fitxers d'idiomes han tingut un vocabulari honest des del primer commit
 * —`errors.forbidden`, `errors.notFound`, `errors.offline`,
 * `errors.rateLimited`— i cada pantalla mostrava `errors.network` o
 * `errors.generic` en lloc d'aquests, perquè res no aplicava un codi d'error
 * de Postgres a una frase. Així que a un soci la sessió del qual havia caducat
 * li deien que la xarxa no funcionava, i a algú en un soterrani li deien que
 * tornés a provar com si tornar a provar pogués funcionar.
 *
 * La distinció no és cosmètica. Cadascun porta a un lloc diferent: esperar,
 * tornar a entrar, demanar-ho a la junta, o parar.
 */
export function errorKey(error: unknown, online = navigator.onLine): string {
  // Abans que l'offline: triar un fitxer que no es pot llegir no té res a
  // veure amb la cobertura, i dir-li «mira la xarxa» és enviar algú a
  // comprovar una cosa que no és.
  if (error instanceof UnreadableImage) return 'errors.notAnImage'
  // També abans: «necessites connexió» és cert, però calla l'única cosa que
  // cal saber, que no sortirà sol i que s'ha de tornar a fer.
  if (error instanceof NotSaved) return 'errors.notSaved'

  if (!online) return 'errors.offline'

  if (error instanceof DbError) {
    // Abans que el codi: un refús que porta el seu nom sap més de si mateix
    // que la classe a la qual pertany.
    const named = HINTS[error.hint]
    if (named !== undefined) return named
    // 42501 insufficient_privilege: una política ha dit que no. Tornar-ho a provar
    // mai no ajuda.
    if (error.code === '42501') return 'errors.forbidden'
    // La classe 42 és la resta de privilegis i objectes no definits, el 22 entrada
    // no vàlida, el 23 una restricció. Un soci no hi pot fer res.
    if (/^(?:42|22|23)/.test(error.code)) return 'errors.generic'
    // P0002 no_data_found: les RPC el llancen per a la cosa que no hi és: «esdeveniment
    // inexistent», «aquesta persona no està fitxada», «aquest grau no existeix»,
    // «proposta inexistent». Dotze llocs, i cadascun deia a la persona que la
    // xarxa estava caiguda.
    if (error.code === 'P0002') return 'errors.notFound'
    // P0001 és el valor per defecte de plpgsql per a un `raise` sense codi, i els
    // dos llocs que l'usen són negatives de negoci: un esdeveniment que encara té
    // punts, i un perfil que no és actiu. Cap de les dues no va exactament de
    // permisos, així que aquesta és la clau més honesta a l'abast, però no la
    // correcta: una frase per cas necessitaria que aquestes dues RPC portessin
    // codis propis.
    if (error.code === 'P0001') return 'errors.forbidden'
    // 55000 object_not_in_prerequisite_state: un sol lloc, i és el generador
    // d'invitacions que no troba un codi lliure. Aquest sí que es recupera a la
    // segona, així que «torna a provar d'aquí un moment» és el consell correcte.
    if (error.code === '55000') return 'errors.generic'
    // Els de PostgREST: cap fila on n'hi calia una, i els seus errors d'anàlisi.
    if (error.code === 'PGRST116') return 'errors.notFound'
    // 202 és una funció que la memòria cau de l'esquema no té, 203 és una els
    // arguments de la qual ja no coincideixen. A la pràctica volen dir el mateix:
    // l'app es va desplegar i les migracions no. «Torna a provar d'aquí un moment»
    // és un consell que mai no pot funcionar en aquest cas, i qui el llegeix sol
    // ser qui ho pot arreglar.
    if (error.code === 'PGRST202' || error.code === 'PGRST203') return 'errors.behindServer'
    if (error.code.startsWith('PGRST')) return 'errors.generic'
    if (error.code === '429') return 'errors.rateLimited'
    // Amb codi, el servidor ha contestat: no és la cobertura. Sense codi és que
    // la petició no hi ha arribat o que ha respost la passarel·la.
    if (error.code !== '') return 'errors.generic'
  }

  // Qualsevol altra cosa és una fallada de transport o un servidor que no ha contestat.
  return 'errors.network'
}
