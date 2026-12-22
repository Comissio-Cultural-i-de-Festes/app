import { unwrap, unwrapAs } from '@/lib/db'
import type { Escola } from '@/lib/model'
import { supabase } from '@/lib/supabase'

/**
 * The five first-run answers.
 *
 * Two statements, not one, because the phone number lives in a different table
 * from everything else — `profile_contact`, alongside the email the provider
 * gave us, so that `select('*')` on `profiles` can be handed to any member
 * without leaking anybody's number.
 *
 * L'Instagram és la cinquena i no costa cap petició: viu a `profiles`, o sigui
 * que és una clau més al `update` que ja hi havia. És també la raó per la qual
 * es demana aquí i no només a `/perfil/editar` —ningú no entra als ajustos a
 * oferir el seu compte pel seu compte, i una columna que neix buida per a
 * tothom no serveix de res.
 */

export interface Degree {
  readonly id: string
  readonly nom: string
}

export const onboardingKeys = {
  degrees: (escola: Escola | null) => ['onboarding', 'degrees', escola] as const,
  /** La llista de cada escola a la vegada, per invalidar-la quan la junta
   *  n'edita una. */
  allDegrees: () => ['onboarding', 'degrees'] as const,
}

/**
 * Els graus que s'ofereixen en una escola.
 *
 * Des de la base de dades i no una constant aquí: la llista és de la
 * universitat i no d'aquesta app, canvia quan la universitat obre un programa,
 * i la junta la pot editar sense un deploy. La pot llegir un perfil que encara
 * és pendent, que és exactament qui mira aquesta pantalla.
 */
export async function fetchDegrees(escola: Escola): Promise<Degree[]> {
  return unwrapAs<Degree[]>(
    supabase.from('graus').select('id, nom').eq('escola', escola).order('ordre').order('nom'),
  )
}

export interface FirstRunAnswers {
  /** `'fora'` és qui no és de cap de les tres: es desa com a `extern`, amb l'escola a null. */
  readonly escola: Escola | 'fora'
  readonly grau: string | null
  readonly curs: number | null
  readonly instagram: string | null
  readonly telefon: string | null
}

export async function saveFirstRun(userId: string, answers: FirstRunAnswers): Promise<void> {
  await unwrap(
    supabase
      .from('profiles')
      .update({
        // Les dues columnes a la mateixa sentència: `profiles_extern_sense_escola`
        // no deixa ser extern amb escola, i tampoc s'ha de poder quedar a mig camí.
        escola: answers.escola === 'fora' ? null : answers.escola,
        extern: answers.escola === 'fora',
        grau: answers.grau,
        curs: answers.curs,
        instagram: answers.instagram,
      })
      .eq('id', userId)
      .select('id'),
  )

  // `update`, mai `upsert`. No hi ha permís d'INSERT a profile_contact per
  // disseny, i la fila segur que existeix perquè el trigger sobre auth.users
  // la crea: un upsert seria refusat per un motiu aliè al que ha passat.
  await unwrap(
    supabase
      .from('profile_contact')
      .update({ telefon: answers.telefon })
      .eq('id', userId)
      .select('id'),
  )
}

/**
 * Un número de telèfon tal com l'escriu algú, conservat com l'ha escrit.
 *
 * Sense normalitzar ni lògica de país: la junta els llegeix per trobar gent en
 * un grup de WhatsApp, no per marcar-los des del programari, i un número
 * desfigurat a E.164 per una suposició sobre el país és pitjor que un amb
 * espais. Només es refusa la brossa evident.
 */
export function looksLikePhone(value: string): boolean {
  const digits = value.replace(/\D/g, '')
  return digits.length >= 9 && digits.length <= 15
}
