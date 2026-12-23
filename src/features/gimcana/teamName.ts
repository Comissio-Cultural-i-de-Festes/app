import type { TFunction } from 'i18next'

import type { Escola } from '@/lib/model'

/**
 * Com es diu un equip: l'escola, el `nom` o el número. `nom` és obligatori perquè una fila que no
 * en porti no compili. El número és `ordre` (migració 97) i, si no hi és, l'índex.
 */
export function teamName(
  team: {
    readonly nom: string | null
    readonly escola: string | null
    readonly ordre?: number | undefined
  },
  index: number,
  t: TFunction,
): string {
  // `escolaShort`, perquè `escolaOf` és la forma amb «de».
  if (team.escola !== null) return t(`escolaShort.${team.escola as Escola}`)
  if (team.nom != null && team.nom !== '') return team.nom
  return t('gimcana.teamNumber', { n: team.ordre ?? index + 1 })
}
