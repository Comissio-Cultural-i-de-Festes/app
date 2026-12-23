import type { DoorNow, JuntaHomeData } from './homeApi'

/**
 * Quina porta pinta el rebedor si n'hi ha més d'una (migració 89). La tria es desa en aquest mòbil,
 * perquè cadascú fa porta a un lloc. Sense tria, o si ja ha caducat, la primera.
 */

/** `portes` si la base les porta; contra una d'abans de la 89, la porta sola. */
export function portesDe(data: JuntaHomeData): readonly DoorNow[] {
  if (data.portes !== undefined) return data.portes
  return data.porta === null ? [] : [data.porta]
}

export function portaTriada(portes: readonly DoorNow[], triada: string | null): DoorNow | null {
  return portes.find((p) => p.id === triada) ?? portes[0] ?? null
}

/** Exportada perquè tancar la sessió l'esborri (`oblidaLesPortes`). */
export const PORTA_TRIADA_KEY = 'comi.junta.porta'
const KEY = PORTA_TRIADA_KEY

// L'emmagatzematge pot no existir —finestra privada, dades esborrades— i
// llavors la porta és la primera, que és un bon lloc on caure.
export function portaRecordada(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function recordaPorta(id: string): void {
  try {
    localStorage.setItem(KEY, id)
  } catch {
    // Sense on desar-la, la tria dura el que duri la pantalla oberta.
  }
}
