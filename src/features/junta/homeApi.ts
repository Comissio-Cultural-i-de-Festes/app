import { DbError } from '@/lib/db'
import { supabase } from '@/lib/supabase'

/**
 * Una sola crida per al rebedor. `de_pagament` no es declara a posta: amb `no_pagats`
 * n'hi ha prou.
 */

export interface DoorNow {
  readonly id: string
  readonly titulo: string
  readonly starts_at: string
  /**
   * Quan s'acaba, des de la migració 89, perquè una casa rural pugui dir «de
   * divendres a diumenge». Opcional perquè contra una base d'abans no arriba, i
   * `null` quan l'esdeveniment no en té.
   */
  readonly ends_at?: string | null
  readonly ubicacion: string | null
  readonly plazas: number | null
  readonly diuen_si: number
  readonly fitxats: number
  /** Esperant una plaça i esperant una decisió, sumades. */
  readonly esperen: number
  /**
   * Qui ve i encara no ha passat pel Bizum, i zero quan no hi ha res a cobrar.
   * La condició del preu viu a la funció, no aquí.
   */
  readonly no_pagats: number
  /**
   * Fotos de la gimcana esperant que algú digui si valen, i `null` quan
   * l'esdeveniment no en té cap. Zero i cap no són el mateix: amb zero el camí
   * cap a la cua ha de sortir igual, perquè durant una festa s'omple i es
   * buida cada pocs minuts i és quan està buida que algú hi va a mirar.
   */
  readonly gimcana_cua: number | null
}

export interface JuntaHomeData {
  /** La primera de `portes`: la que el rebedor ensenyava abans de la 89. */
  readonly porta: DoorNow | null
  /**
   * Tots els esdeveniments de la finestra, en ordre d'inici (migració 89). Es
   * llegeix sempre per `portesDe`, que sap què fer quan no arriba.
   */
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
