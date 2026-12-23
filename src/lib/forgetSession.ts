import type { QueryClient } from '@tanstack/react-query'

/**
 * En canviar d'usuari es buida la cau, URL signades incloses. Penja del canvi de sessió, que també
 * cobreix la caducitat i les altres pestanyes. És l'única excepció a
 * `tests/signed-url-keys.test.ts`.
 */
export function forgetOnUserChange(
  client: QueryClient,
  previous: string | null,
  current: string | null,
): string | null {
  if (previous !== null && previous !== current) client.clear()
  return current
}
