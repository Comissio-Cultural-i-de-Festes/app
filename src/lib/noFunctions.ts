/**
 * Substitut buit del client de funcions: l'app no crida cap Edge Function des del navegador. Vegeu
 * `noRealtime.ts`.
 */
export class FunctionsClient {
  constructor() {
    throw new Error('Les funcions no van al paquet: treu l’àlies de vite.config.ts.')
  }
}
export class FunctionsError extends Error {}
export class FunctionsFetchError extends FunctionsError {}
export class FunctionsRelayError extends FunctionsError {}
export class FunctionsHttpError extends FunctionsError {}
export const FunctionRegion = {}
