/**
 * El client de funcions de Supabase, sense funcions.
 *
 * L'app parla amb la base per RPC i no crida cap Edge Function des del navegador:
 * les que hi ha les dispara la base mateixa. El mateix que `noRealtime.ts`, i amb
 * la mateixa prova al darrere.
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
