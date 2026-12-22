import type { TFunction } from 'i18next'

import {
  AMuntar,
  Activitats,
  type Adhesiu,
  AlVolant,
  CapDeSetmana,
  Copilot,
  DeLesPrimeres,
  DeTot,
  EntradaISortida,
  Primera,
  VaSerIdeaMeva,
} from './adhesius'

/**
 * `cinc`, `deu` i `vint_i_cinc` són tres insígnies a la base i una sola targeta amb
 * nivells a la graella. L'agrupació només és aquí.
 */

/** Els codis tal com els guarda `public.badges`. */
export type BadgeCode =
  | 'primera'
  | 'cinc'
  | 'deu'
  | 'vint_i_cinc'
  | 'cap_de_setmana'
  | 'de_tot'
  | 'al_volant'
  | 'copilot'
  | 'a_muntar'
  | 'va_ser_idea_meva'
  | 'entrada_i_sortida'
  | 'de_les_primeres'

export interface BadgeCard {
  /** La clau de traducció, `badges.<key>.title` i `.hint`. */
  readonly key: string
  /** Un codi, o tres quan la targeta té nivells. En ordre de dificultat. */
  readonly codes: readonly BadgeCode[]
  readonly Art: Adhesiu
  /** Quantes activitats val cada nivell. Només la targeta de comptar en té. */
  readonly levels?: readonly number[]
}

/** L'ordre és el de la graella dibuixada, i és l'ordre en què es guanyen. */
export const CATALOGUE: readonly BadgeCard[] = [
  { key: 'primera', codes: ['primera'], Art: Primera },
  {
    key: 'activitats',
    codes: ['cinc', 'deu', 'vint_i_cinc'],
    Art: Activitats,
    levels: [5, 10, 25],
  },
  { key: 'capDeSetmana', codes: ['cap_de_setmana'], Art: CapDeSetmana },
  { key: 'deTot', codes: ['de_tot'], Art: DeTot },
  { key: 'alVolant', codes: ['al_volant'], Art: AlVolant },
  { key: 'aMuntar', codes: ['a_muntar'], Art: AMuntar },
  { key: 'copilot', codes: ['copilot'], Art: Copilot },
  { key: 'vaSerIdeaMeva', codes: ['va_ser_idea_meva'], Art: VaSerIdeaMeva },
  { key: 'entradaISortida', codes: ['entrada_i_sortida'], Art: EntradaISortida },
  { key: 'deLesPrimeres', codes: ['de_les_primeres'], Art: DeLesPrimeres },
]

export const TOTAL_CARDS = CATALOGUE.length

export function isEarned(card: BadgeCard, earned: ReadonlySet<string>): boolean {
  return card.codes.some((c) => earned.has(c))
}

/** La targeta que conté un codi, per poder celebrar-ne una de nova. */
export function cardOf(code: string): BadgeCard | null {
  return CATALOGUE.find((c) => c.codes.some((x) => x === code)) ?? null
}

/**
 * El nivell més alt que porta la targeta de comptar, que és el número de
 * l'adhesiu. Sense nivells, res.
 */
export function levelOf(card: BadgeCard, earned: ReadonlySet<string>): number | undefined {
  return card.levels?.filter((_, i) => earned.has(card.codes[i] ?? '')).at(-1)
}

/**
 * Com es guanya, per a qui encara no la té. La de comptar diu on ets i no quant
 * et falta.
 */
export function hintOf(card: BadgeCard, attended: number | undefined, t: TFunction): string {
  return card.levels === undefined || attended === undefined || attended === 0
    ? t(`badges.${card.key}.hint`)
    : t('badges.progress', { n: attended, target: card.levels[0] })
}
