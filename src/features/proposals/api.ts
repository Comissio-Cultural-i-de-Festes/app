import { withDeadline } from '@/features/door/api'
import { DbError, isPermanent, unwrapAs } from '@/lib/db'
import { IDEAS, NotSaved, type Queued, drop, isMine, put, retryLater, waiting } from '@/lib/queue'
import { isSessionOf } from '@/lib/queueSession'
import { supabase } from '@/lib/supabase'

/**
 * Idees, entre esdeveniments.
 *
 * La llista sencera torna en una sola consulta. No cal cap funció definer, i
 * això no és casual: `proposals.vots` el manté un disparador i és dins del
 * grant de lectura, mentre que els vots individuals no ho són — així la llista
 * es pot ordenar per un recompte que ningú no pot inflar ni llegir fila a fila.
 *
 * Què veu cada soci ho decideix `prop_select_member`, no aquí: les idees
 * obertes i acceptades són de tothom, i una de rebutjada arriba al seu autor
 * i a ningú més. Filtrar també al client seria una segona còpia d'aquesta
 * regla, i acabarien desviant-se.
 */

export interface Proposal {
  readonly id: string
  readonly titol: string
  readonly descripcio: string | null
  readonly estat: 'oberta' | 'acceptada' | 'descartada'
  readonly event_id: string | null
  readonly nota_junta: string | null
  readonly decided_at: string | null
  readonly vots: number
  readonly user_id: string
  readonly created_at: string
  readonly autor: { readonly nombre: string; readonly avatar_url: string | null } | null
  readonly decisor: { readonly nombre: string } | null
  /** El títol ve d'`event_title` des de la migració 44: un salt més, i null
   *  mentre la revelació el tapi. */
  readonly esdeveniment: {
    readonly event_title: { readonly titulo: string } | null
    readonly starts_at: string
  } | null
}

export const proposalKeys = {
  list: () => ['proposals'] as const,
  myVotes: () => ['proposals', 'votes'] as const,
}

const COLUMNS =
  'id, titol, descripcio, estat, event_id, nota_junta, decided_at, vots, user_id, created_at, ' +
  'autor:profiles!proposals_user_id_fkey(nombre, avatar_url), ' +
  'decisor:profiles!proposals_decided_by_fkey(nombre), ' +
  'esdeveniment:events!proposals_event_id_fkey(starts_at, event_title(titulo))'

export async function fetchProposals(): Promise<Proposal[]> {
  return unwrapAs<Proposal[]>(
    supabase
      .from('proposals')
      .select(COLUMNS)
      // La més votada primer, i la més antiga primer en un empat: qui ho va dir
      // abans ha esperat més.
      .order('vots', { ascending: false })
      .order('created_at', { ascending: true }),
  )
}

/**
 * Quines he avalat.
 *
 * Una consulta a part en lloc d'un embed, perquè `pv_select_self` només
 * publica les meves files — un embed tornaria buit per a les dels altres i es
 * llegiria com «ningú no ha votat».
 */
export async function fetchMyVotes(): Promise<Set<string>> {
  const rows = await unwrapAs<{ proposal_id: string }[]>(
    supabase.from('proposal_votes').select('proposal_id'),
  )
  return new Set(rows.map((r) => r.proposal_id))
}

export async function vote(proposalId: string, userId: string, on: boolean): Promise<void> {
  // El recompte de `proposals.vots` és feina d'un disparador. Aquí no es toca, i
  // no es podria: no és dins del grant d'actualització.
  const { error } = on
    ? await supabase.from('proposal_votes').insert({ proposal_id: proposalId, user_id: userId })
    : await supabase.from('proposal_votes').delete().eq('proposal_id', proposalId)
  if (error) throw new DbError(error)
}

/**
 * Una idea en camí, tingui o no senyal.
 *
 * S'apunta abans d'enviar-la i s'esborra quan arriba: el mateix ordre que un
 * escaneig a la porta, i per la mateixa raó. Una petició que es penja trenta
 * segons es perdria entremig.
 *
 * L'id es genera aquí i s'envia, així que un reenviament és la mateixa idea i
 * no una segona. Per això el grant d'inserció es va obrir a la migració 30.
 */
export interface QueuedIdea extends Queued {
  readonly id: string
  readonly titol: string
  readonly descripcio: string | null
  readonly userId: string
}

async function send(idea: QueuedIdea): Promise<void> {
  const { error } = await withDeadline((signal) =>
    supabase
      .from('proposals')
      .insert({
        id: idea.id,
        user_id: idea.userId,
        titol: idea.titol,
        descripcio: idea.descripcio,
      })
      .abortSignal(signal),
  )
  // 23505 vol dir que la clau primària ja hi és: un intent anterior va arribar i
  // només es va perdre la resposta. Res a fer, i no és un error.
  if (error !== null && error.code !== '23505') throw new DbError(error)
}

export async function propose(titol: string, descripcio: string, userId: string): Promise<void> {
  const idea: QueuedIdea = {
    id: crypto.randomUUID(),
    titol: titol.trim(),
    descripcio: descripcio.trim() === '' ? null : descripcio.trim(),
    userId,
    at: Date.now(),
    tries: 0,
  }
  const saved = await put(IDEAS, idea)

  try {
    await send(idea)
    if (saved) await drop(IDEAS, idea.id)
  } catch (cause) {
    // Un rebuig es diu com a rebuig, estigui desat o no: «no s'ha pogut desar»
    // portaria algú a buscar senyal per un títol que el CHECK rebutja. I fora de la
    // cua: el text es queda a la pantalla, i tornar a publicar-lo en faria dues.
    if (isPermanent(cause)) {
      if (saved) await drop(IDEAS, idea.id)
      throw cause
    }
    // No apuntada i no enviada: la pantalla ha de conservar el text i dir-ho,
    // en lloc d'enviar el soci a una llista on mai no arribarà.
    if (!saved) throw new NotSaved(cause)
    // Es deixa a la cua a propòsit: la idea queda apuntada de totes maneres.
    await retryLater(IDEAS, idea.id)
    throw cause
  }
}

/** Quantes idees encara esperen per ser enviades. */
export async function queuedIdeas(): Promise<number> {
  return (await waiting<QueuedIdea>(IDEAS)).length
}

/**
 * Envia el que espera. S'atura al primer error en lloc de martellejar.
 *
 * Excepte els que el servidor rebutja pel que diuen (classe 22 o 23): es
 * tornarien a rebutjar cada vegada, i, com que van primer, retenen cada
 * idea que tenen darrere.
 *
 * Un buidatge a la vegada: qui arriba segon rep el resultat del primer.
 */
export function flushIdeas(): Promise<number> {
  flushing ??= drain().finally(() => {
    flushing = null
  })
  return flushing
}

let flushing: Promise<number> | null = null

async function drain(): Promise<number> {
  let sent = 0
  for (const idea of await waiting<QueuedIdea>(IDEAS)) {
    if (!isMine(idea) || !(await withDeadline(() => isSessionOf(idea.owner)).catch(() => false)))
      break
    try {
      await send(idea)
      await drop(IDEAS, idea.id)
      sent += 1
    } catch (cause) {
      await retryLater(IDEAS, idea.id)
      if (cause instanceof DbError && /^2[23]/.test(cause.code)) continue
      break
    }
  }
  return sent
}

/** Només mentre ningú no l'ha avalat: treure-la també trauria el seu vot. */
export async function withdraw(proposalId: string): Promise<void> {
  const { error } = await supabase.from('proposals').delete().eq('id', proposalId)
  if (error) throw new DbError(error)
}

/** Què va respondre la decisió. `ja_decidida` és una resposta, no una fallada. */
export type Decision = 'acceptada' | 'descartada' | 'ja_decidida'

export async function decide(
  id: string,
  accepta: boolean,
  nota: string,
  eventId: string | null,
): Promise<Decision> {
  const { data, error } = await supabase.rpc('admin_decide_proposal', {
    p_id: id,
    p_accepta: accepta,
    p_nota: nota,
    ...(eventId === null ? {} : { p_event_id: eventId }),
  })
  if (error) throw new DbError(error)
  return (data as unknown as { estat: Decision }).estat
}
