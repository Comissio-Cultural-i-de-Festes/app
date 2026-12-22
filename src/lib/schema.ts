import type { Database } from './database.types'

/**
 * Els tipus generats fallen en la nul·litat: les vistes la perden i les funcions
 * `TABLE` no en donen. Les columnes surten de l'esquema i la nul·litat es declara aquí.
 */

/**
 * Columnes que una vista no pot demostrar que no són nul·les, però la taula
 * base sí que ho declara.
 */
type Definite<T, K extends keyof T> = Omit<T, K> & { readonly [P in K]-?: NonNullable<T[P]> }

type PublicEvent = Database['public']['Views']['events_public']['Row']

/**
 * `titulo` no hi és: ve d'`event_title` i és NULL fins a la revelació (migració 44).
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
