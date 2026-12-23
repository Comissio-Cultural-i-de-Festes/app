import { createClient, type PostgrestError } from '@supabase/supabase-js'

import { env } from '@/config/env'

import type { Database } from './database.types'

/**
 * La clau anon és pública; la barrera és la RLS. Amb PKCE, un enllaç màgic obert en un
 * altre lloc no es completa: per això hi ha el codi.
 */
/**
 * La clau que supabase-js tria per defecte, escrita per llegir la sessió sense xarxa.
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
  // Els tipus Args són per funció: el payload el comprova Postgres, i aquí només el nom.
  args?: Record<string, unknown>,
): Promise<{ data: T | null; error: PostgrestError | null }> {
  const res = await supabase.rpc(fn, args as never)
  return { data: res.data as T | null, error: res.error }
}
