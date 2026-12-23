import type { PostgrestError } from '@supabase/supabase-js'

/**
 * Una fallada de PostgREST, com a error llançat.
 *
 * supabase-js retorna `{ data, error }` en lloc de rebutjar, i un `if (error)`
 * oblidat es llegeix com un resultat buit: un rànquing sense ningú, un inici
 * sense esdeveniments. Totes les consultes passen per aquí perquè les pantalles
 * puguin ensenyar la fallada.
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

  /** El HINT distingeix refusos amb el mateix codi (`using hint`, migració 81). */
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

/** El cast es fa només aquí; el perquè és a `lib/schema.ts`. */
export async function unwrapAs<T>(query: PromiseLike<Result<unknown>>): Promise<T> {
  return (await unwrap(query)) as T
}
