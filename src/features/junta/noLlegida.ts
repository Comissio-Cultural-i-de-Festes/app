/** Sense cobertura la consulta no falla, queda en pausa: també compta. */
export function noLlegida(q: {
  readonly data: unknown
  readonly isError: boolean
  readonly isPaused: boolean
}): boolean {
  return q.data === undefined && (q.isError || q.isPaused)
}
