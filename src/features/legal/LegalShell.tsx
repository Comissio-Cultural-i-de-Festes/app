import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useBack } from '@/lib/useBack'

/**
 * Es llegeixen sense sessió. Enrere va per l'historial, perquè la porta no és cap ruta.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

export function LegalShell({
  title,
  lead,
  children,
}: {
  readonly title: string
  readonly lead: string
  readonly children: ReactNode
}) {
  const { t } = useTranslation()
  const { back } = useBack()

  return (
    <main className="min-h-dvh bg-app pb-[calc(var(--ds-safe-bottom)+40px)] [overflow-wrap:anywhere]">
      <div
        className={`sticky top-0 z-10 bg-app pt-[max(calc(var(--ds-safe-top)+4px),12px)] pb-4 ${GUTTER}`}
      >
        <button
          type="button"
          onClick={back}
          className="-ml-2 min-h-[44px] px-2 text-md font-bold text-fg-secondary"
        >
          <span aria-hidden="true">‹ </span>
          {t('legal.back')}
        </button>
      </div>

      <div className={`pt-2 ${GUTTER}`}>
        <h1 className="display text-d-md [text-wrap:balance]">{title}</h1>
        <p className="mt-5 text-lg text-fg-secondary [text-wrap:pretty]">{lead}</p>
      </div>

      {children}
    </main>
  )
}

/** Els paràgrafs arriben traduïts perquè `i18n-unused` vegi els prefixos sencers. */
export function LegalSection({
  title,
  paragraphs,
}: {
  readonly title: string
  readonly paragraphs: readonly string[]
}) {
  return (
    <section className={`pt-9 ${GUTTER}`}>
      <h2 className="eyebrow text-fg">{title}</h2>
      {paragraphs.map((text, i) => (
        <p
          key={text.slice(0, 24) + String(i)}
          className="mt-5 text-base leading-[1.45] text-fg-secondary [text-wrap:pretty]"
        >
          {text}
        </p>
      ))}
    </section>
  )
}
