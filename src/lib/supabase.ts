import { createClient, type PostgrestError } from '@supabase/supabase-js'

import { env } from '@/config/env'

import type { Database } from './database.types'

/**
 * El client del navegador. La clau anon és pública per disseny —viatja en
 * aquest paquet i es veu a les eines de desenvolupament. La seguretat a nivell
 * de fila (Row Level Security) és el límit.
 *
 * Es manté PKCE (el valor per defecte de supabase-js) en lloc del flux implícit:
 * manté els tokens fora del fragment de la URL i fora de l'historial del
 * navegador. El cost és que el verificador de codi viu a l'emmagatzematge
 * d'aquest context, així que un enllaç màgic demanat aquí i obert en un altre
 * lloc no es pot completar —cosa que a iOS no és un cas rar, és el camí normal.
 * Vegeu features/entry: el mateix correu també porta un codi de sis dígits, i és
 * això el que el cobreix.
 */
/**
 * On es desa la sessió. És exactament la clau que supabase-js tria per defecte
 * —`sb-<primer tros del host>-auth-token`—, escrita aquí perquè la porta de
 * l'app la necessita llegir sense passar per la biblioteca: amb el testimoni
 * caducat i sense xarxa, `getSession()` torna `null`, però la sessió segueix
 * desada i diu de qui és el mòbil, que és el que cal per ensenyar el QR.
 * Canviar-la tancaria la sessió de tothom.
 */
export const AUTH_STORAGE_KEY = `sb-${new URL(env.supabaseUrl).hostname.split('.')[0] ?? ''}-auth-token`

export const supabase = createClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
  auth: {
    storageKey: AUTH_STORAGE_KEY,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
  },
})

/**
 * PostgREST tipa un payload d'RPC com a `any`. Estrènyer-lo aquí manté el cast
 * en un sol lloc revisable, en lloc de repartir-lo per les pantalles.
 */
type Fn = keyof Database['public']['Functions']

export async function rpc<T>(
  fn: Fn,
  // Els tipus Args generats són per funció i no es poden expressar per a un
  // wrapper genèric, així que el payload el comprova Postgres i no aquí.
  // El NOM de la funció sí que es comprova, que és la meitat que sol sortir
  // mal escrita.
  args?: Record<string, unknown>,
): Promise<{ data: T | null; error: PostgrestError | null }> {
  const res = await supabase.rpc(fn, args as never)
  return { data: res.data as T | null, error: res.error }
}
