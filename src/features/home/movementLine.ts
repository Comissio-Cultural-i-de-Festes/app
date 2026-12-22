import type { useTranslation } from 'react-i18next'

import { firstName } from '@/features/session/profile'

type Translate = ReturnType<typeof useTranslation>['t']

/**
 * «S'hi han apuntat avui: Marc, Júlia i 3 més», és a dir, dos noms i després
 * un recompte.
 *
 * El prototip ho escriu a l'inrevés, amb els noms primer i els seus articles:
 * «En Marc, la Júlia i 3 més s'han apuntat avui». El català necessita saber si
 * cada persona és en o la, i aquesta app no guarda el gènere de ningú. Demanar
 * el gènere, en dues caselles, per guanyar un article no val la pena. Després
 * de dos punts, els noms nus es llegeixen com una llista i no com una frase
 * amb alguna cosa que falta.
 *
 * El verb encara concorda amb quantes persones hi ha en total, no amb quantes
 * se'n citen. El servidor envia els dos noms més recents i el total, no tots
 * els noms: l'endemà d'una festa gran es va anunciar que n'eren 245.
 */
export function movementLine(names: readonly string[], total: number, t: Translate): string {
  return t('home.movement.line', {
    people: peopleLine(names, total, t),
    count: Math.max(total, Math.min(names.length, 2)),
  })
}

/** Dos noms i un recompte: «Marc, Júlia i 3 més». */
export function peopleLine(names: readonly string[], total: number, t: Translate): string {
  const shown = names.slice(0, 2).map(firstName)
  const others = Math.max(0, total - shown.length)

  // La «i» va amb el que acaba la llista. Amb un recompte després, els dos noms
  // van separats per una coma, o la línia diria «Marc i Júlia i 2 més».
  const listed = shown.join(others > 0 ? t('home.movement.comma') : t('home.movement.and'))
  return others > 0 ? t('home.movement.more', { people: listed, count: others }) : listed
}
