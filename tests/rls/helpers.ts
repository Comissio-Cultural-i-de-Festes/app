import { execFileSync } from 'node:child_process'

import { createClient, type PostgrestError } from '@supabase/supabase-js'

import type { Database } from '../../src/lib/database.types'

/**
 * La segona capa de tests: les mateixes polítiques, però accedides com les
 * accedeix l'app — a través de Kong i PostgREST, amb un token real de GoTrue.
 *
 * pgTAP no pot veure res d'això. Una vista que es va oblidar de `security_invoker`
 * retorna exactament les files que esperen aquests tests, i també les retorna per
 * a taules que el cridant no pot llegir; a la inversa, una fuita per embedding de
 * PostgREST no té cap signatura a nivell SQL. Cap de les dues capes és redundant.
 */

interface StackEnv {
  apiUrl: string
  anonKey: string
  serviceKey: string
}

function fromSupabaseStatus(): StackEnv {
  // Només claus de l'stack local. La clau service_role del servei allotjat mai no
  // apareix en aquest repo, ni a .env.example, ni al CI — salta totes les
  // polítiques de supabase/.
  const out = execFileSync('npx', ['supabase', 'status', '-o', 'env'], {
    encoding: 'utf8',
    shell: process.platform === 'win32',
  })
  const read = (key: string): string => {
    const m = new RegExp(`^${key}="?([^"\\n\\r]+)"?$`, 'm').exec(out)
    if (!m?.[1]) throw new Error(`${key} not found in \`supabase status\`. Is the stack up?`)
    return m[1]
  }
  return {
    apiUrl: read('API_URL'),
    anonKey: read('ANON_KEY'),
    serviceKey: read('SERVICE_ROLE_KEY'),
  }
}

export const stack: StackEnv =
  process.env.API_URL && process.env.ANON_KEY && process.env.SERVICE_ROLE_KEY
    ? {
        apiUrl: process.env.API_URL,
        anonKey: process.env.ANON_KEY,
        serviceKey: process.env.SERVICE_ROLE_KEY,
      }
    : fromSupabaseStatus()

export const anonClient = () =>
  createClient<Database>(stack.apiUrl, stack.anonKey, { auth: { persistSession: false } })

export const serviceClient = () =>
  createClient<Database>(stack.apiUrl, stack.serviceKey, { auth: { persistSession: false } })

export type Client = ReturnType<typeof anonClient>

/**
 * PostgREST retorna `any` per a una càrrega d'RPC. Tipar-la aquí manté el cast
 * en un sol lloc revisable, en lloc d'estar escampat per totes les asserciones.
 */
export async function rpc<T>(
  client: Client,
  fn: string,
  args?: Record<string, unknown>,
): Promise<{ data: T | null; error: PostgrestError | null }> {
  const res = await client.rpc(fn as never, args as never)
  return { data: res.data as T | null, error: res.error }
}

// GoTrue limita la freqüència dels inicis de sessió. Una suite que inicia
// sessió a cada test comença a fallar a mig camí, i les fallades es mouen d'una
// execució a una altra, que és el pitjor tipus d'inestabilitat per perseguir.
const sessions = new Map<string, Client>()

export async function as(handle: string): Promise<Client> {
  const cached = sessions.get(handle)
  if (cached) return cached

  const client = createClient<Database>(stack.apiUrl, stack.anonKey, {
    auth: { persistSession: false },
  })
  const { error } = await client.auth.signInWithPassword({
    email: `${handle}@example.test`,
    password: 'test-password-0000',
  })
  if (error) throw new Error(`sign-in failed for ${handle}: ${error.message}`)

  sessions.set(handle, client)
  return client
}

/**
 * Ids de les dades de prova, escrits a mà perquè una asserció no pugui passar
 * perquè una cerca s'ha trencat.
 */
export const F = {
  alfa: '00000000-0000-4000-8000-000000000001',
  bravo: '00000000-0000-4000-8000-000000000002',
  charlie: '00000000-0000-4000-8000-000000000003', // potser on e1
  delta: '00000000-0000-4000-8000-000000000004', // no on e1
  golf: '00000000-0000-4000-8000-000000000007',
  juntaAlfa: '00000000-0000-4000-8000-0000000000a1',
  hidden: '00000000-0000-4000-8000-0000000000b3',
  pendent: '00000000-0000-4000-8000-0000000000b1',
  baixa: '00000000-0000-4000-8000-0000000000b2', // ja no és soci
  e1: '00000000-0000-4000-8000-0000000000e1', // published, revealed, free, unlimited
  e2: '00000000-0000-4000-8000-0000000000e2', // publicat, encara no destapat
  e3: '00000000-0000-4000-8000-0000000000e3', // unpublished
  e4: '00000000-0000-4000-8000-0000000000e4', // published, revealed, places + price
} as const
