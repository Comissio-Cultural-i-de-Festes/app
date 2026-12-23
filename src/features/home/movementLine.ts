import type { useTranslation } from 'react-i18next'

import { firstName } from '@/features/session/profile'

type Translate = ReturnType<typeof useTranslation>['t']

/**
 * «Marc, Júlia i 3 més»: sense articles perquè no es guarda el gènere. El verb concorda
 * amb el total.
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
