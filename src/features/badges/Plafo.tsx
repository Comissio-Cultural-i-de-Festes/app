import type { ReactNode, Ref } from 'react'
import { useTranslation } from 'react-i18next'

import { type BadgeCard, levelOf } from './catalogue'

/** Un adhesiu dibuixat. `buit` és el forat del que encara no hi és. */
export function Dibuix({
  card,
  earned,
  buit = false,
  className = '',
}: {
  readonly card: BadgeCard
  readonly earned: ReadonlySet<string>
  readonly buit?: boolean
  readonly className?: string
}) {
  return (
    <svg
      viewBox="0 0 120 120"
      aria-hidden="true"
      className={`block overflow-visible ${buit ? 'adhesiu-buit' : ''} ${className}`}
    >
      <card.Art nivell={levelOf(card, earned)} />
    </svg>
  )
}

/** Com cauen enganxats: cap de recte, i sempre igual per al mateix lloc. */
const GIRS = [-8, 6, -4, 9, -6, 4, -10, 7, -3, 8]
const SALTS = [0, 14, 4, 10, -4, 8, 2, 12, -2, 6]

/**
 * El plafó vermell amb els adhesius enganxats.
 *
 * Torts i una mica desalineats, que és com queden els adhesius quan els enganxa
 * algú. La inclinació surt de la posició i no de l'atzar: si a cada obertura
 * caiguessin diferent no semblarien enganxats, semblarien llançats.
 */
export function Plafo({
  title,
  count,
  cards,
  earned,
  onOpen,
  newest,
  children,
}: {
  readonly title: string
  readonly count: string
  readonly cards: readonly BadgeCard[]
  readonly earned: ReadonlySet<string>
  /** Sense, els adhesius es miren i no es toquen: els d'un altre soci. */
  readonly onOpen?: ((card: BadgeCard) => void) | undefined
  /** El que acaba d'arribar, perquè qui el fa volar sàpiga on aterra. */
  readonly newest?: { readonly key: string; readonly ref: Ref<HTMLSpanElement> } | undefined
  readonly children?: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <section className="bg-brand-cta px-[var(--ds-gutter)] pt-9 pb-10 text-on-brand">
      <div className="flex items-baseline justify-between gap-6">
        <h2 className="display text-d-s">{title}</h2>
        <span className="display tabular flex-none text-d-s">{count}</span>
      </div>
      {cards.length === 0 ? null : (
        <ul className="mt-7 grid grid-cols-3 gap-x-5 gap-y-10">
          {cards.map((card, i) => {
            const name = t(`badges.${card.key}.title`)
            const art = (
              <span
                ref={newest?.key === card.key ? newest.ref : undefined}
                className="block"
                style={{
                  rotate: `${String(GIRS[i % GIRS.length] ?? 0)}deg`,
                  translate: `0 ${String(SALTS[i % SALTS.length] ?? 0)}px`,
                }}
              >
                <Dibuix
                  card={card}
                  earned={earned}
                  className="w-full drop-shadow-[0_1.5px_0_rgb(0_0_0/0.28)]"
                />
              </span>
            )
            return (
              <li key={card.key}>
                {onOpen === undefined ? (
                  <>
                    {art}
                    <span className="sr-only">{name}</span>
                  </>
                ) : (
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-label={name}
                    onClick={() => {
                      onOpen(card)
                    }}
                    className="block w-full border-0 bg-transparent p-0 focus-visible:outline-on-brand"
                  >
                    {art}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {children}
    </section>
  )
}

/** Els que falten: el forat, el nom i com es guanya. */
export function Falten({
  cards,
  earned,
  hint,
  onOpen,
}: {
  readonly cards: readonly BadgeCard[]
  readonly earned: ReadonlySet<string>
  readonly hint: (card: BadgeCard) => string
  readonly onOpen: (card: BadgeCard) => void
}) {
  const { t } = useTranslation()
  return (
    <ul>
      {cards.map((card) => (
        <li key={card.key} className="border-t border-surface-7">
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
              onOpen(card)
            }}
            className="flex w-full items-center gap-7 border-0 bg-transparent px-0 py-5 text-left"
          >
            <Dibuix card={card} earned={earned} buit className="w-[52px] flex-none" />
            <span className="min-w-0">
              <span className="block text-lg font-bold">{t(`badges.${card.key}.title`)}</span>
              <span className="block text-base text-fg-muted [text-wrap:pretty]">{hint(card)}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
