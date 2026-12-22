import { unwrapAs } from '@/lib/db'
import { supabase } from '@/lib/supabase'

/** Per saber qui ha fet què i poder respondre una petició de dades. */

/**
 * Accions amb una persona com a `target_id` (no hi ha clau forana). En afegir-ne una,
 * posar `{{target}}` a la frase dels tres idiomes.
 */
export const ACCIONS_AMB_PERSONA: ReadonlySet<string> = new Set([
  'assistencia_directa',
  'award_points',
  'avis',
  'nom_directe',
  'retira_avis',
])

export interface AuditRow {
  readonly id: string
  readonly accio: string
  readonly target_id: string | null
  readonly detall: unknown
  readonly created_at: string
  readonly profiles: { readonly nombre: string } | null
}

export const PAGE = 40

export const auditKeys = {
  page: (page: number) => ['junta', 'audit', page] as const,
}

/** Sense cau: l'`staleTime` d'un minut amagava la fila que s'acaba d'escriure. */
export const AUDIT_SEMPRE_FRESC = { staleTime: 0 } as const

/** `actor_id` pot ser null (`on delete set null`): la fila es conserva. */
export async function fetchAudit(page: number): Promise<AuditRow[]> {
  const from = page * PAGE
  return unwrapAs<AuditRow[]>(
    supabase
      .from('audit_log')
      .select('id, accio, target_id, detall, created_at, profiles!audit_log_actor_id_fkey(nombre)')
      .order('created_at', { ascending: false })
      .range(from, from + PAGE - 1),
  )
}

/**
 * Sense clau forana no hi ha `embed`: es resol amb la llista de socis. `null` si el
 * compte ja no hi és.
 */
export function targetNom(row: AuditRow, noms: ReadonlyMap<string, string>): string | null {
  if (!ACCIONS_AMB_PERSONA.has(row.accio)) return null
  if (row.target_id === null) return null
  return noms.get(row.target_id) ?? null
}
