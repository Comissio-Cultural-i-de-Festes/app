import type { PostgrestError } from '@supabase/supabase-js'

/**
 * Una fallada de PostgREST com a error llançat: supabase-js no rebutja. Un 500 de la passarel·la no
 * porta `code`, encara que el tipus digui que sí; per això es posa la cadena buida.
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

/** Errors que repetits fallaran igual (classes 42, 22, 23 i PGRST1): no es reintenten. */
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

/** El perquè del cast és a `lib/schema.ts`. */
export async function unwrapAs<T>(query: PromiseLike<Result<unknown>>): Promise<T> {
  return (await unwrap(query)) as T
}
