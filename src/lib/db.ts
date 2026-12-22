import type { PostgrestError } from '@supabase/supabase-js'

/**
 * A PostgREST failure, as a thrown error.
 *
 * supabase-js returns `{ data, error }` rather than rejecting, which means a
 * forgotten `if (error)` reads as an empty result — a leaderboard with nobody
 * in it, a home screen with no events. Every query goes through here so a
 * failure is a failure and the screens can show it.
 *
 * `code` ÉS `string` PER AL COMPILADOR I POT NO ARRIBAR MAI. El tipus de
 * supabase-js el declara obligatori, però el que hi posa és el que venia al
 * cos de la resposta, i un 500 de la passarel·la —o qualsevol cosa que
 * contesti abans que PostgREST— no en porta cap. Aleshores això valia
 * `undefined` i `errorKey()` petava a `code.startsWith('PGRST')`: la pantalla
 * sencera queia a la pantalla de «alguna cosa s'ha trencat» just quan hauria
 * d'haver ensenyat una frase. Que un error trenqui l'app és exactament el
 * camí que no es prova mai.
 *
 * La cadena buida i no un codi inventat: no coincideix amb cap branca, o sigui
 * que `errorKey()` acaba a `errors.network`, que és el que una resposta sense
 * codi de Postgres vol dir de debò.
 */
export class DbError extends Error {
  readonly code: string

  /**
   * El token que un refús de negoci es posa per nom.
   *
   * `raise ... using hint = 'avis_sostre'` omple el camp HINT de l'error, i
   * PostgREST el reenvia tal qual al cos de la resposta —comprovat contra la
   * passarel·la, no deduït—. Serveix per a la cosa que el codi sol no sap dir:
   * `avisa()` té set refusos diferents i tots set són 22023, o sigui que pel
   * codi són el mateix error i la pantalla no pot contestar cap dels dos que
   * tenen remei. El missatge també hi arriba, i no s'hi mira: és prosa
   * catalana d'una migració, i una frase es reescriu sense pensar que algú la
   * comparava.
   *
   * Cadena buida quan no n'hi ha, pel mateix motiu que `code`: no coincideix
   * amb cap entrada i el classificador continua avall.
   */
  readonly hint: string

  constructor(error: PostgrestError) {
    super(error.message)
    this.name = 'DbError'
    this.code = error.code ?? ''
    this.hint = error.hint ?? ''
  }
}

/**
 * Errors que tornaran a fallar exactament de la mateixa manera.
 *
 * La classe 42 són privilegis i objectes no definits, el 22 és entrada no
 * vàlida, el 23 és una restricció. PGRST1xx és PostgREST que no pot analitzar
 * la petició. Cap d'aquests no es corregeix esperant, i tornar-ho a provar
 * costa a un soci tres segons de rodet abans que aparegui el mateix missatge.
 */
const PERMANENT = /^(?:42|22|23|PGRST1)/

export function isPermanent(error: unknown): boolean {
  return error instanceof DbError && PERMANENT.test(error.code)
}

interface Result<T> {
  data: T | null
  error: PostgrestError | null
}

/** Per a consultes que han de retornar alguna cosa. Una fila que falta és un error. */
export async function unwrap<T>(query: PromiseLike<Result<T>>): Promise<T> {
  const { data, error } = await query
  if (error) throw new DbError(error)
  if (data === null) throw new Error('The query succeeded and returned nothing.')
  return data
}

/** Per a `.maybeSingle()`, on no tenir cap fila és una resposta legítima. */
export async function unwrapMaybe<T>(query: PromiseLike<Result<T>>): Promise<T | null> {
  const { data, error } = await query
  if (error) throw new DbError(error)
  return data
}

/**
 * Igual que `unwrap`, per a les consultes el tipus generat de les quals se sap
 * que és incorrecte.
 *
 * Les formes corregides viuen a lib/schema.ts amb el motiu de cada correcció.
 * Aquest és l'únic lloc on passa l'afirmació, en lloc d'un `as` a cada crida
 * on ningú no llegiria el motiu.
 */
export async function unwrapAs<T>(query: PromiseLike<Result<unknown>>): Promise<T> {
  return (await unwrap(query)) as T
}
