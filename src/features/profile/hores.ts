import type { EventType } from '@/lib/model'

/**
 * Les hores del curs. El càlcul és de `private.minuts_persona`; aquí només es decideix quan una
 * fila porta segona línia.
 */

/** Una activitat del desglossament. El que torna `my_hores()` a `files`. */
export interface HoresFila {
  readonly event_id: string
  /** Null només si l'activitat s'ha quedat sense títol, cosa que la RPC no deixa. */
  readonly titol: string | null
  readonly starts_at: string
  readonly tipo: EventType
  /** Null si falta l'entrada o la sortida. No és zero. */
  readonly minuts: number | null
  readonly verificat: boolean
}

/** El que torna `my_hores()`. */
export interface Hores {
  /** Quan comença el curs, o null si la junta no té cap període global. */
  readonly des_de: string | null
  readonly fins_a: string | null
  readonly minuts: number
  readonly minuts_provisionals: number
  readonly quantes: number
  readonly files: readonly HoresFila[]
}

/** Les coses excepcionals que una fila pot haver de dir. */
export type HoraNota = 'reunio' | 'sense_sortida' | 'pendent'

/**
 * Les notes d'una fila, en ordre de lectura. «Sense sortida» substitueix «pendent» perquè la
 * persona ho pot resoldre.
 */
export function notesDeLaFila(fila: HoresFila): readonly HoraNota[] {
  const notes: HoraNota[] = []
  if (fila.tipo === 'reunio') notes.push('reunio')
  if (fila.minuts === null) notes.push('sense_sortida')
  else if (!fila.verificat) notes.push('pendent')
  return notes
}
