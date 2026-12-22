/**
 * El client de Realtime, sense Realtime.
 *
 * L'app no obre cap canal: tot el que és viu es torna a demanar en tornar-hi, en
 * recuperar la xarxa o cada tants segons, i no hi ha cap `.channel()` enlloc.
 * Però `createClient` de supabase-js construeix igualment un `RealtimeClient`, i
 * amb ell venien la biblioteca de canals i la de sòcols de sota: una quarta part
 * del tros de Supabase, que cada telèfon baixava per no fer-la servir mai.
 *
 * `vite.config.ts` posa aquest fitxer al lloc de `@supabase/realtime-js`. El que
 * hi ha és el que supabase-js crida tot sol: construir-lo i passar-li el testimoni
 * cada vegada que la sessió canvia. La resta peta amb una frase i no en silenci:
 * qui un dia vulgui un canal ha de treure l'àlies, i ho ha de saber de seguida.
 *
 * `supabaseAlias.test.ts` comprova les dues coses que això dona per fetes: que
 * supabase-js no en demana res més, i que ningú a `src/` obre un canal.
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
