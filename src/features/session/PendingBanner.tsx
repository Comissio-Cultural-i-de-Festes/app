import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { InviteCodeSheet } from './InviteCodeSheet'
import { Button } from '@/ui/Button/Button'

/**
 * A `TabLayout`, per a totes les pestanyes. Desplegada el primer cop (va al flux i
 * empeny); plegada és `fixed` i es recorda a `localStorage`. Només per a pendents, no
 * per a baixes.
 */

/** El fons, igual a les dues cares. */
const SKIN = 'border-b border-surface-6 bg-surface-3'

export function PendingBanner({
  showing,
  collapsed,
  collapse,
}: {
  readonly showing: boolean
  readonly collapsed: boolean
  readonly collapse: (next: boolean) => void
}) {
  const { t } = useTranslation()
  const [asking, setAsking] = useState(false)

  if (!showing) return null

  return (
    <>
      <div
        className={
          collapsed
            ? 'fixed top-0 left-1/2 z-30 w-full max-w-[var(--ds-shell-max-w)] -translate-x-1/2 pt-[var(--ds-safe-top-min)]'
            : 'pt-[var(--ds-safe-top-min)]'
        }
      >
        {collapsed ? (
          <button
            type="button"
            aria-expanded={false}
            onClick={() => collapse(false)}
            className={`flex min-h-[var(--ds-banner-h)] w-full items-center gap-[9px] px-[var(--ds-gutter)] py-4 text-left ${SKIN}`}
          >
            <span
              aria-hidden="true"
              className="size-[7px] flex-none rounded-full bg-warning-deep"
            />
            <span className="flex-1 text-sm-lo font-bold text-warning-deep [text-wrap:pretty]">
              {t('pending.title')}
            </span>
            <span className="flex-none text-sm-lo font-bold text-fg-muted">
              {t('pending.expand')} ›
            </span>
          </button>
        ) : (
          <div className={`px-[var(--ds-gutter)] pt-8 pb-9 ${SKIN}`}>
            <div className="flex items-start justify-between gap-5">
              <p className="eyebrow-sm text-warning-deep">{t('pending.eyebrow')}</p>
              <button
                type="button"
                aria-expanded
                onClick={() => collapse(true)}
                className="-mt-4 -mr-3 flex min-h-[44px] min-w-[44px] flex-none items-center justify-center text-base font-bold text-fg-muted"
              >
                {t('pending.collapse')}
              </button>
            </div>

            <p className="display mt-3 text-d-xs leading-none [text-wrap:balance]">
              {t('pending.title')}
            </p>
            <p className="mt-5 text-md leading-[1.35] text-fg-secondary [text-wrap:pretty]">
              {t('pending.body')}
            </p>

            {/* Es diu també el que sí que es pot fer. */}
            <div className="mt-7 flex gap-4">
              <div className="flex-1 border-t border-surface-6 pt-4">
                <p className="eyebrow-sm text-success">{t('pending.canLabel')}</p>
                <p className="mt-[5px] text-sm-lo leading-[1.35] text-fg-muted [text-wrap:pretty]">
                  {t('pending.can')}
                </p>
              </div>
              <div className="flex-1 border-t border-surface-6 pt-4">
                <p className="eyebrow-sm text-warning-deep">{t('pending.cannotLabel')}</p>
                <p className="mt-[5px] text-sm-lo leading-[1.35] text-fg-muted [text-wrap:pretty]">
                  {t('pending.cannot')}
                </p>
              </div>
            </div>

            <Button variant="secondary" className="mt-8" onClick={() => setAsking(true)}>
              {t('pending.haveCode')}
            </Button>
            <p className="mt-5 text-sm-lo leading-[1.4] text-fg-muted-lo [text-wrap:pretty]">
              {t('pending.haveCodeHint')}
            </p>
          </div>
        )}
      </div>

      {asking ? (
        <InviteCodeSheet
          onClose={() => {
            setAsking(false)
          }}
        />
      ) : null}
    </>
  )
}
