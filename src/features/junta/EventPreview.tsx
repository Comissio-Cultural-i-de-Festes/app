import { type ReactNode, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { formatPrice } from '@/features/event/api'
import { Cover, Fact, Places } from '@/features/event/detail'
import { HiddenChip } from '@/features/event/Teaser'
import { eventTitle } from '@/features/event/title'
import { whenText } from '@/features/event/whenText'
import { HomeHero } from '@/features/home/HomeHero'
import { INTL_LOCALE, type Locale } from '@/i18n/locales'
import { Button } from '@/ui/Button/Button'
import { useModalFocus } from '@/ui/Modal/useModalFocus'

/**
 * The two crops use the member components at the member column width.
 * Scheduled events can be checked in both reveal states before saving.
 */
export interface PreviewData {
  readonly titulo: string
  readonly teaser: string
  readonly startsAt: Date | null
  readonly endsAt: Date | null
  readonly ubicacion: string
  readonly plazas: number | null
  readonly precioCents: number
  readonly coverUrl: string | null
  readonly transport: string
  readonly descripcion: string
  /** Whether the reveal clock is set and still in the future. */
  readonly hidden: boolean
}

const GUTTER = 'px-[var(--ds-gutter)]'

export function EventPreview({
  data,
  locale,
  onClose,
}: {
  readonly data: PreviewData
  readonly locale: Locale
  readonly onClose: () => void
}) {
  const { t } = useTranslation()
  const panel = useRef<HTMLDivElement>(null)
  const [surface, setSurface] = useState<'home' | 'detail'>('detail')
  const [showRevealed, setShowRevealed] = useState(false)
  useModalFocus(panel, onClose)

  const covered = data.hidden && !showRevealed
  const title = covered ? null : data.titulo.trim() || t('junta.form.previewTitle')
  const coverUrl = covered ? null : data.coverUrl
  const price = formatPrice(data.precioCents, INTL_LOCALE[locale]) ?? t('event.facts.free')
  const close = (
    <button
      type="button"
      onClick={onClose}
      aria-label={t('actions.close')}
      className="grid size-[44px] flex-none place-items-center rounded-full bg-[oklch(0.15_0.012_25/0.7)] text-2xl text-fg backdrop-blur-[6px]"
    >
      <span aria-hidden="true">✕</span>
    </button>
  )

  return (
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label={t('junta.form.preview')}
      tabIndex={-1}
      className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-canvas"
    >
      <div className="mx-auto min-h-dvh max-w-[var(--ds-shell-max-w)] bg-app">
        <div
          className={`sticky top-0 z-10 border-b border-surface-7 bg-app pt-[max(calc(var(--ds-safe-top)+4px),12px)] pb-4 ${GUTTER}`}
        >
          <div className="flex items-start gap-4">
            <div role="group" aria-label={t('junta.form.preview')} className="flex flex-1 gap-4">
              <ModeButton selected={surface === 'home'} onClick={() => setSurface('home')}>
                {t('nav.home')}
              </ModeButton>
              <ModeButton selected={surface === 'detail'} onClick={() => setSurface('detail')}>
                {t('junta.form.previewDetail')}
              </ModeButton>
            </div>
            {surface === 'home' ? close : null}
          </div>
          {data.hidden ? (
            <div role="group" aria-label={t('junta.form.reveal')} className="mt-4 flex gap-4">
              <ModeButton selected={covered} onClick={() => setShowRevealed(false)}>
                {t('junta.form.previewBeforeReveal')}
              </ModeButton>
              <ModeButton selected={!covered} onClick={() => setShowRevealed(true)}>
                {t('junta.form.previewAfterReveal')}
              </ModeButton>
            </div>
          ) : null}
        </div>

        {surface === 'home' ? (
          <HomeHero title={title} start={data.startsAt} locale={locale} coverUrl={coverUrl} />
        ) : (
          <>
            <Cover coverUrl={coverUrl} phase="upcoming" corner={close} />
            <section className={`flex items-start justify-between gap-6 pt-8 ${GUTTER}`}>
              <h1 className="display min-w-0 text-d-md [overflow-wrap:break-word] [text-wrap:balance]">
                {eventTitle(title)}
              </h1>
              {covered ? <HiddenChip /> : null}
            </section>
            <section className={`mt-9 border-y border-surface-7 py-8 ${GUTTER}`}>
              {data.startsAt === null ? null : (
                <Fact
                  label={t('event.facts.when')}
                  value={whenText(data.startsAt, data.endsAt, locale, t)}
                />
              )}
              {covered ? (
                <Fact label={t('event.facts.where')} value={t('event.teaser.notYet')} unknown />
              ) : data.ubicacion.trim() === '' ? null : (
                <Fact label={t('event.facts.where')} value={data.ubicacion} />
              )}
              <Fact
                label={t('event.facts.price')}
                value={covered ? t('event.teaser.notYet') : price}
                unknown={covered}
              />
            </section>
          </>
        )}

        {covered ? (
          <p className={`pt-9 pb-12 text-md text-fg-muted [text-wrap:pretty] ${GUTTER}`}>
            {t('junta.form.previewHiddenFields')}
          </p>
        ) : surface === 'detail' ? (
          <>
            <Places
              total={data.plazas}
              puntos={0}
              left={data.plazas}
              going={0}
              phase="upcoming"
              waiting={0}
            />
            {data.teaser.trim() === '' ? null : (
              <p className={`pt-8 text-lg text-fg-secondary [text-wrap:pretty] ${GUTTER}`}>
                {data.teaser}
              </p>
            )}
            {data.transport.trim() === '' ? null : (
              <section className={`pt-12 ${GUTTER}`}>
                <h2 className="eyebrow text-fg-muted">{t('event.transport')}</h2>
                <p className="mt-6 text-base text-fg-secondary [text-wrap:pretty]">
                  {data.transport}
                </p>
              </section>
            )}
            {data.descripcion.trim() === '' ? null : (
              <p className={`pt-9 pb-8 text-base text-fg-secondary [text-wrap:pretty] ${GUTTER}`}>
                {data.descripcion}
              </p>
            )}
          </>
        ) : null}

        <div className={`pt-9 pb-[calc(var(--ds-safe-bottom)+24px)] ${GUTTER}`}>
          <Button variant="secondary" onClick={onClose}>
            {t('junta.form.previewBack')}
          </Button>
        </div>
      </div>
    </div>
  )
}

function ModeButton({
  selected,
  onClick,
  children,
}: {
  readonly selected: boolean
  readonly onClick: () => void
  readonly children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={
        'min-h-[44px] min-w-0 flex-1 border px-4 py-2 text-sm font-bold [overflow-wrap:anywhere] [text-wrap:balance] ' +
        (selected ? 'border-fg-dim bg-surface-2 text-fg' : 'border-border-strong text-fg-muted')
      }
    >
      {children}
    </button>
  )
}
