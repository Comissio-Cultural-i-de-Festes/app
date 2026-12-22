import { DbError, unwrap, unwrapAs } from '@/lib/db'
import { AVATARS, avatarImage, keepOnly, uploadAvatar } from '@/lib/storage'
import { supabase } from '@/lib/supabase'

import type { Hores } from './hores'
import type { Streak } from './streak'

/**
 * D'on han sortit els punts, i què ha passat últimament.
 *
 * Tots dos llegeixen `points_log`, que cada soci pot llegir només per a ell
 * mateix i per a ningú més. El desglossament es calcula aquí i no a SQL: són
 * una dotzena de files, agrupar-les al client no costa res, i una vista seria
 * una cosa més els privilegis de la qual s'han d'encertar.
 */

/**
 * Els motius que el llibre major admet, i n'hi ha dos que resten.
 *
 * `avis` i `avis_retirat` arriben amb la migració 73 i NO els escriu mai
 * `award_points`: la seva porta és `avisa()` i `retira_avis()`. Aquí són un
 * motiu com qualsevol altre a posta —`byMotive()` ja documenta que una línia
 * pot quedar en negatiu i que s'hi queda igualment—, perquè el que el soci ha
 * de veure al perfil és la resta i la seva devolució, les dues, i no un forat.
 */
export type PointMotive =
  | 'asistencia'
  | 'montaje'
  | 'trajo_gente'
  | 'propuso'
  | 'conduir'
  | 'manual'
  | 'avis'
  | 'avis_retirat'

export interface PointRow {
  readonly id: string
  readonly motivo: PointMotive
  readonly puntos: number
  readonly created_at: string
  readonly nota: string | null
  /**
   * Des de la migració 44 el títol viu a `event_title` i s'hi arriba amb un
   * salt més, perquè `points_log` no hi té clau forana: hi arriba per
   * `events`. Si l'esdeveniment encara no està revelat, la política deixa la
   * fila fora i això és null —el registre de punts d'una festa que encara no
   * es pot dir surt amb el motiu i no amb el nom.
   */
  readonly events: { readonly event_title: { readonly titulo: string } | null } | null
}

export const profileScreenKeys = {
  points: (userId: string) => ['profile', 'points', userId] as const,
  attended: (userId: string) => ['profile', 'attended', userId] as const,
  streak: (userId: string) => ['profile', 'streak', userId] as const,
  hores: (userId: string) => ['profile', 'hores', userId] as const,
}

/**
 * La ratxa, calculada pel servidor a cada crida.
 *
 * No es desa enlloc a posta: un comptador desat es desquadraria el dia que la
 * junta desfés un fitxatge amb `admin_undo_checkin`. El que decideix quines
 * activitats compten viu tot a `private.streak_rows()`, i el client no en sap
 * res — ni ho ha de saber, perquè una regla que viu al navegador és una regla
 * que es pot reescriure.
 */
export async function fetchStreak(): Promise<Streak> {
  const { data, error } = await supabase.rpc('my_streak')
  if (error) throw new DbError(error)
  return data as unknown as Streak
}

/**
 * Les hores del curs, també calculades a cada crida.
 *
 * Igual que la ratxa: la regla de qui fa quantes hores viu tota a
 * `private.minuts_persona`, i el client rep el total ja fet. Aquí no es pot
 * passar cap paràmetre a posta — la funció es filtra sola per `auth.uid()`,
 * així que no hi ha cap manera de demanar les d'un altre.
 */
export async function fetchHores(): Promise<Hores> {
  const { data, error } = await supabase.rpc('my_hores')
  if (error) throw new DbError(error)
  return data as unknown as Hores
}

/**
 * Les files d'una sola persona, i el filtre no és opcional.
 *
 * `points_log` té dues polítiques de lectura: una per a les teves pròpies files
 * i una que dona a un administrador tot el llibre major. Confiar en la seguretat
 * a nivell de fila per acotar-ho funciona perfectament per a un soci normal, i
 * mostra a algú de la junta tot l'historial de punts de l'associació com si fos
 * el seu propi — que és el que feia fins que es va afegir aquesta línia.
 *
 * Es diu `Of` i no `My` des que la junta llegeix el llibre major d'un altre
 * des de `/junta/socis/:id`: la consulta és exactament la mateixa, i el que
 * canvia entre les dues pantalles és quina política la deixa passar. Dues
 * còpies voldrien dir que el dia que el filtre s'hagi de tocar només se'n
 * toqui una.
 */
/**
 * Quantes files baixa com a màxim.
 *
 * S'exporta perquè qui les SUMA ha de poder saber que n'hi podria haver més:
 * un total fet sobre una llista retallada és un número fals, i callar-ho a la
 * pantalla que existeix precisament per quadrar els punts seria pitjor que no
 * ensenyar-ne cap. Amb `rows.length === LIMIT_PUNTS` no se sap si n'hi ha 200
 * o 400, i és exactament el que la nota diu: que la llista s'ha acabat aquí.
 */
export const LIMIT_PUNTS = 200

export async function fetchPointsOf(userId: string): Promise<PointRow[]> {
  return unwrapAs<PointRow[]>(
    supabase
      .from('points_log')
      .select('id, motivo, puntos, created_at, nota, events(event_title(titulo))')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(LIMIT_PUNTS),
  )
}

/** Quants esdeveniments a què has anat de veritat. Comptats, no llistats. */
export async function fetchAttendedCount(userId: string): Promise<number> {
  const { count, error } = await supabase
    .from('attendances')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('estado', 'asistio')

  if (error) throw new DbError(error)
  return count ?? 0
}

export interface MotiveTotal {
  readonly motivo: PointMotive
  readonly punts: number
  readonly vegades: number
}

/**
 * Totals per motiu, del més gran al més petit.
 *
 * Les correccions són files negatives al mateix llibre, així que un motiu pot
 * sumar zero o menys; igualment han de sortir a la llista, perquè «muntatge 0»
 * després d'una discussió és informació, i una línia que falta no ho és.
 */
export function byMotive(rows: readonly PointRow[]): MotiveTotal[] {
  const totals = new Map<PointMotive, MotiveTotal>()

  for (const row of rows) {
    const seen = totals.get(row.motivo)
    totals.set(row.motivo, {
      motivo: row.motivo,
      punts: (seen?.punts ?? 0) + row.puntos,
      vegades: (seen?.vegades ?? 0) + 1,
    })
  }

  return [...totals.values()].sort((a, b) => b.punts - a.punts)
}

export async function setHideFromRanking(userId: string, hidden: boolean): Promise<void> {
  await unwrap(
    supabase.from('profiles').update({ hide_from_ranking: hidden }).eq('id', userId).select('id'),
  )
}

/**
 * El nom i l'Instagram, que és el que porta el botó «Desa».
 *
 * Van pel `update` directe i no per una RPC: `profiles` té el `grant update`
 * columna a columna des de la migració 03 i `profiles_update_self` a la 04, i
 * el disparador `private.profiles_guard()` refusa `role`, `estat`, `id` i
 * `created_at` encara que algú els afegeixi al mateix `update`. La barrera ja
 * hi és; una RPC només hi afegiria una signatura per mantenir.
 *
 * El `.select('id')` no és decoració: sense ell un `update` que cap fila
 * satisfà torna 200 amb un array buit, i això és indistinguible d'haver desat.
 *
 * UNA SOLA SENTÈNCIA I NO DUES. Les dues columnes són de la mateixa taula, així
 * que partir-ho en `setMyName` i `setMyInstagram` només compraria dues anades i
 * tornades i un estat impossible d'explicar: el nom desat, l'Instagram refusat
 * amb un 23514, i una pantalla que diu que ha fallat mentre la meitat ja hi és.
 * Amb una sentència, o hi són tots dos o no hi és cap.
 *
 * `instagram` s'envia sempre, també quan és null: és així com es treu, i
 * ometre'l voldria dir que un cop posat no es pot desar mai més la seva
 * absència.
 */
export async function setMyNameAndInstagram(
  userId: string,
  nombre: string,
  instagram: string | null,
): Promise<void> {
  await unwrap(
    supabase.from('profiles').update({ nombre, instagram }).eq('id', userId).select('id'),
  )
}

/**
 * Puja la foto i la deixa apuntada al perfil, en aquest ordre.
 *
 * Primer l'objecte i després la columna. A l'inrevés hi hauria un instant amb
 * `avatar_url` apuntant a un camí que encara no existeix, i durant aquell
 * instant la cara de la persona és un marc trencat a totes les llistes on
 * surt. Si la pujada falla, la columna no s'ha tocat i la foto d'abans encara
 * hi és.
 *
 * I l'anterior se'n va després, quan la columna ja apunta a la nova. Abans no
 * s'esborrava: era una segona operació que podia fallar tota sola i deixar
 * l'error a la pantalla d'algú que ja havia acabat. Però deixar-la volia dir
 * que cada canvi de foto quedava a Storage per sempre, i l'espai és un de sol
 * per a totes les fotos de l'app. `keepOnly` no llança mai i no s'espera: si
 * falla, l'objecte el recull l'escombrada diària (migració 91).
 */
export async function setMyPhoto(userId: string, file: Blob): Promise<void> {
  const body = await avatarImage(file)
  const path = await uploadAvatar(body, userId)
  await unwrap(supabase.from('profiles').update({ avatar_url: path }).eq('id', userId).select('id'))
  void keepOnly(AVATARS, userId, path)
}

/** La de Google, que ja és a `user_metadata` des que la persona va entrar. */
export async function revertToGooglePhoto(userId: string): Promise<void> {
  const { data } = await supabase.auth.getUser()
  const meta = data.user?.user_metadata ?? {}
  const picture =
    typeof meta.avatar_url === 'string' && meta.avatar_url !== ''
      ? meta.avatar_url
      : typeof meta.picture === 'string' && meta.picture !== ''
        ? meta.picture
        : null

  // Sense res a `user_metadata` no es pot tornar enrere, i posar null seria
  // treure-la en comptes de recuperar-la —que és una altra acció, amb el seu
  // propi botó. Passa amb els comptes creats per correu.
  if (picture === null) throw new Error('no google picture')
  await unwrap(
    supabase.from('profiles').update({ avatar_url: picture }).eq('id', userId).select('id'),
  )
  // La de Google no viu al bucket, o sigui que tot el que hi ha a la carpeta sobra.
  void keepOnly(AVATARS, userId, null)
}

/**
 * Treu la foto: la columna a null i la carpeta del bucket buida.
 *
 * La columna primer. Si l'esborrat de l'objecte falla —un permís, una fila que
 * ja no hi és— el que la persona ha demanat ja ha passat: la seva cara no surt
 * enlloc. Un objecte orfe al bucket és brossa; una foto que continua sortint
 * després de dir que la treguis és una promesa incomplerta.
 */
export async function clearMyPhoto(userId: string): Promise<void> {
  await unwrap(supabase.from('profiles').update({ avatar_url: null }).eq('id', userId).select('id'))
  // Esperat, a diferència de canviar-la: aquí treure-la és la funció.
  await keepOnly(AVATARS, userId, null)
}
