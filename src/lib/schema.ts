import type { Database } from './database.types'

/**
 * Formes de les files, preses de l'esquema generat i després corregides.
 *
 * `npm run db:types` encerta quines columnes existeixen i gairebé encerta els
 * seus tipus. S'equivoca en la nul·litat en dues direccions, i totes dues
 * importen:
 *
 *   * Una VISTA esborra el NOT NULL. Postgres no pot demostrar que
 *     `events_public.id` mai és nul a través d'un join, així que cada columna
 *     de cada vista torna com a `| null`. Llegit al peu de la lletra, mostrar el
 *     títol d'un esdeveniment necessitaria una comprovació de nul que mai no
 *     saltarà, i després de la quarta algú arriba a `!` i els nuls de debò
 *     deixen de comprovar-se també.
 *
 *   * Una FUNCIÓ que RETORNA TABLE no té cap informació de nul·litat, així que
 *     el generador marca totes les columnes com a no nul·les. Aquesta és la
 *     direcció perillosa: `avatar_url` i `escola` són realment anul·lables, i
 *     els tipus diuen que no ho són.
 *
 * Així que el conjunt de columnes surt del fitxer generat —si n'esborres una,
 * això deixa de compilar— i la nul·litat es declara aquí, al costat del motiu.
 */

/**
 * Columnes que una vista no pot demostrar que no són nul·les, però la taula
 * base sí que ho declara.
 */
type Definite<T, K extends keyof T> = Omit<T, K> & { readonly [P in K]-?: NonNullable<T[P]> }

type PublicEvent = Database['public']['Views']['events_public']['Row']

/**
 * `titulo` NO hi és, i és el canvi de la migració 44.
 *
 * Abans hi era, perquè `events.titulo` era `not null`. Ara el títol viu a
 * `event_title`, que la revelació filtra, i per tant un esdeveniment no
 * revelat el torna NULL —que és tot el sentit de la funció. Deixar-lo a
 * aquesta llista compilaria igual i mentiria: cada pantalla el pintaria com si
 * sempre hi fos i el teaser sortiria en blanc en comptes de dir «? ? ?».
 */
export type EventRow = Definite<
  PublicEvent,
  | 'id'
  | 'tipo'
  | 'starts_at'
  | 'puntos'
  | 'precio_cents'
  | 'published'
  | 'revelat'
  | 'cal_confirmacio'
  | 'te_cotxes'
  // Les dues de la memòria són `not null` a `events`. `hores_verificat_at` i
  // `hores_verificat_per` no hi són a posta: NULL vol dir «encara no s'ha
  // visat», que és l'estat de partida de tothom.
  | 'a_la_uni'
  | 'minuts_memoria'
>

export type AttendanceTable = Database['public']['Tables']['attendances']['Row']
export type ProfileRow = Database['public']['Tables']['profiles']['Row']
export type PeriodRow = Database['public']['Tables']['ranking_periods']['Row']

export type RankingReturn = Database['public']['Functions']['ranking_period']['Returns'][number]
export type SchoolReturn =
  Database['public']['Functions']['ranking_escoles_period']['Returns'][number]
