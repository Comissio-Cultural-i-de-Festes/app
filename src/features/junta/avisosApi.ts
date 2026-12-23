import { DbError, unwrapAs } from '@/lib/db'
import { rpc, supabase } from '@/lib/supabase'

/**
 * Avisos i catàleg. Tot s'escriu per RPC `security definer`: no hi ha grant d'escriptura. L'RLS
 * ensenya a la junta els avisos de tothom (migració 93), així que les lectures pròpies filtren per
 * `user_id`.
 */

export interface AvisTipus {
  readonly clau: string
  readonly gravetat: number
  readonly punts_suggerits: number
  /** El nom que hi ha posat la junta. Els tipus sembrats porten `null` i es tradueixen. */
  readonly etiqueta: string | null
  readonly actiu: boolean
  readonly ordre: number
}

export interface AvisRow {
  readonly id: string
  readonly user_id: string
  readonly tipus: string
  readonly gravetat: number
  readonly nota: string
  /** El que en va fer la junta (migració 86). */
  readonly mesura_presa: string | null
  readonly event_id: string | null
  /** Qui l'ha proposat. No el pot validar (migració 93). */
  readonly created_by: string | null
  readonly created_at: string
  /** `null`: proposat. No compta i el soci no el veu fins a `valida_avis()`. */
  readonly validat_at: string | null
  /** Els punts que resta o restarà. Un cop validat, mana el llibre major. */
  readonly punts: number
  readonly retirat_at: string | null
  readonly retirat_nota: string | null
  /** Els punts restats, del llibre major. `null` si no en va restar cap. */
  readonly points_log: { readonly puntos: number } | null
}

/** El que necessita el comptador. Sense la nota: la llista no ha de baixar motius de ningú. */
export interface AvisPeriode {
  readonly user_id: string
  readonly gravetat: number
  readonly created_at: string
  /** Null vol dir proposat: encara no compta (migració 93). */
  readonly validat_at: string | null
  readonly retirat_at: string | null
}

/** Els avisos vius d'una persona i el seu pes segons la normativa (migració 84). */
export interface AvisCompte {
  readonly quants: number
  readonly pes: number
}

export const avisosKeys = {
  tipus: () => ['junta', 'avisos', 'tipus'] as const,
  ofMember: (userId: string) => ['junta', 'avisos', 'soci', userId] as const,
  // Penja d'`ofMember` perquè invalidar l'arrel s'emporti totes dues.
  ofMemberPeriode: (userId: string, desDe: string | null, finsA: string | null) =>
    ['junta', 'avisos', 'soci', userId, 'periode', desDe, finsA] as const,
  comptes: (desDe: string | null) => ['junta', 'avisos', 'comptes', desDe] as const,
  // L'arrel: hi ha una entrada per finestra.
  comptesTots: () => ['junta', 'avisos', 'comptes'] as const,
  // Penja de l'arrel `['junta', 'avisos']`, que és la que invalida l'enllaç d'un
  // pendent: un pendent enllaçat neix proposat i ha de sortir a la llista.
  proposats: () => ['junta', 'avisos', 'proposats'] as const,
}

const TIPUS_COLS = 'clau, gravetat, punts_suggerits, etiqueta, actiu, ordre'

const AVIS_COLS =
  'id, user_id, tipus, gravetat, nota, mesura_presa, event_id, created_by, created_at, validat_at, ' +
  'punts, retirat_at, retirat_nota, points_log!avisos_points_log_id_fkey(puntos)'
const COMPTE_COLS = 'user_id, gravetat, created_at, validat_at, retirat_at'

/** Tot el catàleg, retirats inclosos: els avisos antics encara els necessiten. */
export async function fetchAvisTipus(): Promise<AvisTipus[]> {
  return unwrapAs<AvisTipus[]>(
    supabase.from('avis_tipus').select(TIPUS_COLS).order('ordre').order('clau'),
  )
}

/**
 * Els avisos d'una persona. La fitxa de la junta els demana tots; el perfil, els del curs i
 * validats. `desDe` nul vol dir sense límit. Sense `limit`: és una sola persona.
 */
export async function fetchAvisos(
  userId: string,
  desDe: string | null = null,
  finsA: string | null = null,
  nomesValidats = false,
): Promise<AvisRow[]> {
  let q = supabase
    .from('avisos')
    .select(AVIS_COLS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  // Algú de la junta veuria els proposats al seu propi perfil si no es filtressin.
  if (nomesValidats) q = q.not('validat_at', 'is', null)
  if (desDe !== null) q = q.gte('created_at', desDe)
  // Final exclusiu, com el `<` de `periode_curs()`: el primer instant del curs
  // que ve és del curs que ve.
  if (finsA !== null) q = q.lt('created_at', finsA)
  return unwrapAs<AvisRow[]>(q)
}

/**
 * Els avisos del curs de tothom, per als comptadors. Fitat per data perquè PostgREST talla a mil
 * files sense error (`max_rows`). Quins compten ho decideix `compta()`.
 */
export async function fetchAvisComptes(desDe: string | null): Promise<AvisPeriode[]> {
  const q = supabase.from('avisos').select(COMPTE_COLS)
  return unwrapAs<AvisPeriode[]>(desDe === null ? q : q.gte('created_at', desDe))
}

/** Un proposat, amb el nom de qui el rep i de qui l'ha proposat. */
export interface AvisProposat extends AvisRow {
  readonly persona: { readonly nombre: string } | null
  readonly proposa: { readonly nombre: string } | null
}

/** Els que esperen validació. L'RLS els amaga a qui no és de la junta. */
export async function fetchProposats(): Promise<AvisProposat[]> {
  return unwrapAs<AvisProposat[]>(
    supabase
      .from('avisos')
      .select(
        `${AVIS_COLS}, persona:profiles!avisos_user_id_fkey(nombre), ` +
          'proposa:profiles!avisos_created_by_fkey(nombre)',
      )
      .is('validat_at', null)
      .is('retirat_at', null)
      .order('created_at', { ascending: true }),
  )
}

/**
 * Proposa un avís: no compta fins que un altre membre el valida (migració 93). `rpc()` sense tipar
 * perquè el tipus generat no admet `null` a `p_event_id`.
 */
export async function avisa(avis: {
  readonly userId: string
  readonly tipus: string
  /** La triada. Null vol dir «la del tipus», que és el que decideix la base. */
  readonly gravetat: number | null
  readonly nota: string
  /** Opcional. Null vol dir que encara no se n'ha pres cap. */
  readonly mesuraPresa: string | null
  readonly punts: number
  readonly eventId: string | null
}): Promise<string> {
  const { data, error } = await rpc<string>('avisa', {
    p_user_id: avis.userId,
    p_tipus: avis.tipus,
    p_nota: avis.nota,
    p_punts: avis.punts,
    p_event_id: avis.eventId,
    p_gravetat: avis.gravetat,
    p_mesura_presa: avis.mesuraPresa,
  })
  if (error) throw new DbError(error)
  return data ?? ''
}

/** El fa comptar. Ni qui l'ha proposat ni qui el rep poden (42501 amb HINT). */
export async function validaAvis(avisId: string): Promise<void> {
  const { error } = await supabase.rpc('valida_avis', { p_avis_id: avisId })
  if (error) throw new DbError(error)
}

/**
 * Tanca un proposat amb motiu. Si ja s'havia validat, refusa amb `avis_ja_resolt` (migració 93).
 */
export async function rebutjaAvis(avisId: string, nota: string): Promise<void> {
  const { error } = await supabase.rpc('rebutja_avis', { p_avis_id: avisId, p_nota: nota })
  if (error) throw new DbError(error)
}

/**
 * Retira un avís validat. Si havia restat punts, `retira_avis()` escriu la compensació: cal
 * invalidar també els punts de la persona.
 */
export async function retiraAvis(avisId: string, nota: string): Promise<void> {
  const { error } = await supabase.rpc('retira_avis', { p_avis_id: avisId, p_nota: nota })
  if (error) throw new DbError(error)
}

/** En blanc l'esborra: el tipus generat no admet `null` i la base el neteja. */
export async function editaMesuraPresa(avisId: string, mesura: string | null): Promise<void> {
  const { error } = await supabase.rpc('edita_mesura_presa', {
    p_avis_id: avisId,
    p_mesura: mesura ?? '',
  })
  if (error) throw new DbError(error)
}

export async function saveAvisTipus(tipus: {
  readonly clau: string
  readonly gravetat: number
  readonly punts_suggerits: number
  readonly ordre: number
  readonly etiqueta: string | null
  readonly actiu: boolean
}): Promise<void> {
  // Ometre-la i no enviar `null`, per `exactOptionalPropertyTypes`.
  const { error } = await supabase.rpc('admin_set_avis_tipus', {
    p_clau: tipus.clau,
    p_gravetat: tipus.gravetat,
    p_punts_suggerits: tipus.punts_suggerits,
    p_ordre: tipus.ordre,
    p_actiu: tipus.actiu,
    ...(tipus.etiqueta === null ? {} : { p_etiqueta: tipus.etiqueta }),
  })
  if (error) throw new DbError(error)
}
