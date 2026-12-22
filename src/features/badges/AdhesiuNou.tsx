import { useCallback, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useModalFocus } from '@/ui/Modal/useModalFocus'
import { Titol } from '@/ui/Cartell/Titol'
import { move } from '@/ui/motion'

import type { BadgeCard } from './catalogue'
import { Dibuix } from './Plafo'

/**
 * El moment de tenir-ne un de nou, i d'enganxar-lo.
 *
 * UN DELS TRES MOMENTS DE L'APP, i per això surt a tota pantalla: l'adhesiu es
 * desenganxa del paper, i amb un toc se'n va al perfil i s'hi queda. Diu què vas
 * fer i no quants punts val. És el reconeixement el que fa tornar, i no el número.
 *
 * Al perfil i no a la porta. Allà hi ha cua, i el que hi surt és una targeta que
 * porta cap aquí (`NewBadgeCard`).
 *
 * Un, encara que n'hi hagi quatre de nous: els altres ja són al plafó. Una pila de
 * pantalles plenes no és una celebració, és una safata d'entrada.
 */
export function AdhesiuNou({
  card,
  earned,
  onStick,
}: {
  readonly card: BadgeCard
  readonly earned: ReadonlySet<string>
  /** On era l'adhesiu a la pantalla, perquè surti d'allà. */
  readonly onStick: (from: DOMRect | null) => void
}) {
  const { t } = useTranslation()
  const panel = useRef<HTMLDivElement>(null)
  const peel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    move(panel.current, [{ opacity: 0 }, { opacity: 1 }])
    // Es queda desenganxat: la posició final és la del CSS (`style` de sota), i
    // l'animació només hi porta.
    move(
      peel.current,
      [
        { transform: 'none', filter: 'drop-shadow(0 0 0 rgb(0 0 0 / 0))' },
        {
          transform: 'translate(14px, -20px) rotate(9deg) scale(1.05)',
          filter: 'drop-shadow(0 12px 8px rgb(0 0 0 / 0.25))',
        },
      ],
      { length: 'expr', ease: 'stamp', delay: 180 },
    )
  }, [])

  const stick = useCallback(() => {
    onStick(peel.current?.getBoundingClientRect() ?? null)
  }, [onStick])
  useModalFocus(panel, stick)

  return (
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label={`${t('badges.new')}: ${t(`badges.${card.key}.title`)}`}
      tabIndex={-1}
      className="fixed inset-0 z-50 mx-auto flex max-w-[var(--ds-shell-max-w)] flex-col justify-between gap-7 overflow-y-auto bg-app px-[var(--ds-gutter)] pt-[calc(var(--ds-safe-top-min)+18px)] pb-[calc(var(--ds-safe-bottom)+20px)]"
    >
      <p className="display text-d-sm">{t('badges.new')}</p>
      <div className="relative mx-auto w-[min(250px,42svh)] flex-none">
        <Dibuix card={card} earned={earned} buit className="w-full" />
        <div
          ref={peel}
          className="absolute inset-0 [transform:translate(14px,-20px)_rotate(9deg)_scale(1.05)] drop-shadow-[0_12px_8px_rgb(0_0_0/0.25)]"
        >
          <Dibuix card={card} earned={earned} className="w-full" />
        </div>
      </div>
      <div>
        <Titol
          as="h2"
          text={t(`badges.${card.key}.title`)}
          alt={0.5}
          linies={2}
          className="text-brand-icon"
        />
        <p className="mt-5 text-xl leading-[1.35] [text-wrap:pretty]">
          {t(`badges.${card.key}.won`)}
        </p>
        <button
          type="button"
          onClick={stick}
          className="mt-8 min-h-[62px] w-full border-0 bg-brand-cta px-7 text-xl font-bold text-on-brand"
        >
          {t('badges.stick')}
        </button>
      </div>
    </div>
  )
}
