import { DbError } from '@/lib/db'
import { supabase } from '@/lib/supabase'

/** Una sola crida per al rebedor. De `de_pagament` n'hi ha prou amb `no_pagats`. */

export interface DoorNow {
  readonly id: string
  readonly titulo: string
  readonly starts_at: string
  /** Migració 89. Opcional perquè una base anterior no l'envia. */
  readonly ends_at?: string | null
  readonly ubicacion: string | null
  readonly plazas: number | null
  readonly diuen_si: number
  readonly fitxats: number
  /** Esperant una plaça i esperant una decisió, sumades. */
  readonly esperen: number
  /** Qui ve i no ha pagat. Zero si no hi ha res a cobrar. */
  readonly no_pagats: number
  /**
   * Fotos de gimcana per validar. `null`: no hi ha gimcana. Amb zero, l'accés a la cua surt igual.
   */
  readonly gimcana_cua: number | null
}

export interface JuntaHomeData {
  /** La primera de `portes`: la que el rebedor ensenyava abans de la 89. */
  readonly porta: DoorNow | null
  /** Els esdeveniments de la finestra (migració 89). Llegeix-los sempre amb `portesDe`. */
  readonly portes?: readonly DoorNow[]
  readonly pendents: number
  readonly esborranys: number
  readonly propers: number
  readonly socis: number
}

export const juntaHomeKeys = {
  home: () => ['junta', 'home'] as const,
}

export async function fetchJuntaHome(): Promise<JuntaHomeData> {
  const { data, error } = await supabase.rpc('junta_home')
  if (error) throw new DbError(error)
  return data as unknown as JuntaHomeData
}

/** Quantes places lliures hi ha, o null quan l'esdeveniment no té límit. */
export function placesLeft(porta: DoorNow): number | null {
  return porta.plazas === null ? null : Math.max(0, porta.plazas - porta.diuen_si)
}
