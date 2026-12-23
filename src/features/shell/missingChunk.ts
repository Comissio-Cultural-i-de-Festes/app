/** Els navegadors no donen cap codi quan falta un tros de codi: es mira el text del missatge. */
export function isMissingChunk(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return (
    /dynamically imported module/i.test(message) ||
    /Importing a module script failed/i.test(message) ||
    /error loading dynamically imported module/i.test(message) ||
    /Failed to fetch dynamically imported module/i.test(message)
  )
}
