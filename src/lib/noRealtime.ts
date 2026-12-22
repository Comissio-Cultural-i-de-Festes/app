/**
 * Àlies de `@supabase/realtime-js` a `vite.config.ts`, perquè no s'usa i pesava una
 * quarta part del tros. La resta peta; `supabaseAlias.test.ts` ho vigila.
 */
const absent = (): never => {
  throw new Error('Realtime no va al paquet: treu l’àlies de vite.config.ts per fer-lo servir.')
}

export class RealtimeClient {
  setAuth(): Promise<void> {
    return Promise.resolve()
  }

  getChannels(): readonly never[] {
    return []
  }

  channel = absent
  removeChannel = absent
  removeAllChannels = absent
}
