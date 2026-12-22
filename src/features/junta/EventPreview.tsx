import { type ReactNode, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CartellDe } from '@/features/event/CartellDe'
import { CartellFitxa } from '@/features/event/CartellFitxa'
import { Fact, Fets, FetsDe, Qui } from '@/features/event/detail'
import { Tapat } from '@/features/event/Tapat'
import { whenText } from '@/features/event/whenText'
import { toLocale } from '@/i18n/locales'
import { Button } from '@/ui/Button/Button'
import { Titol } from '@/ui/Cartell/Titol'
import { tintaDe } from '@/ui/Cartell/tinta'
import { useModalFocus } from '@/ui/Modal/useModalFocus'

/**
 * El cartell tal com quedarà, abans de desar-lo.
 *
 * Amb els mateixos components que la paret i la fitxa i a la mateixa amplada: si
 * el títol es parteix lleig o la foto no aguanta la tinta, es veu aquí i no al
 * grup de WhatsApp. Un pla programat es pot mirar tapat i destapat.
 */
export interface PreviewData {
  readonly tipo: string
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
  /** Els d'una reunió; a la resta no es pinten. */
  readonly puntos: number
  readonly abast: 'junta' | 'comi'
  readonly revealAt: Date | null
  /** Si el rellotge de la destapada està posat i encara és al futur. */
  readonly hidden: boolean
}

const GUTTER = 'px-[var(--ds-gutter)]'

export function EventPreview({
  data,
  onClose,
}: {
  readonly data: PreviewData
  readonly onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const meeting = data.tipo === 'reunio'
  const panel = useRef<HTMLDivElement>(null)
  const [surface, setSurface] = useState<'home' | 'detail'>('detail')
  const [showRevealed, setShowRevealed] = useState(false)
  useModalFocus(panel, onClose)

  const covered = data.hidden && !showRevealed
  // Sense data encara no hi ha cartell: es posa la d'avui, que és on s'obre el
  // calendari del formulari.
  const [avui] = useState(() => new Date())
  const event = {
    id: 'previsualitzacio',
    tipo: data.tipo,
    titulo: data.titulo.trim() || t('junta.form.previewTitle'),
    starts_at: (data.startsAt ?? avui).toISOString(),
    ends_at: data.endsAt?.toISOString() ?? null,
    ubicacion: data.ubicacion.trim() === '' ? null : data.ubicacion,
    precio_cents: data.precioCents,
    teaser: data.teaser.trim() === '' ? null : data.teaser,
    reveal_at: data.revealAt?.toISOString() ?? null,
  }
  const close = (
    <button
      type="button"
      onClick={onClose}
      aria-label={t('actions.close')}
      className="grid size-[44px] flex-none place-items-center bg-fg text-2xl text-inverse"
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
          {meeting ? null : (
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
          )}
          {meeting ? (
            <div className="flex items-center justify-between gap-4">
              <span className="text-md font-bold text-fg-muted">
                {t(data.abast === 'junta' ? 'meeting.chipScope' : 'meeting.chip')}
              </span>
              {close}
            </div>
          ) : data.hidden ? (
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

        {meeting ? (
          <div className={`pt-7 ${GUTTER}`}>
            <Titol as="h2" text={event.titulo} alt={0.5} linies={3} />
            <div className="pt-8">
              <Fets>
                <Fact
                  label={t('event.facts.when')}
                  value={whenText(data.startsAt ?? avui, data.endsAt, locale, t)}
                  frase
                />
                {event.ubicacion === null ? null : (
                  <Fact label={t('event.facts.where')} value={event.ubicacion} />
                )}
                <Fact
                  label={t('junta.form.points')}
                  value={
                    data.puntos > 0
                      ? t('meeting.points', { punts: data.puntos })
                      : t('meeting.noPoints')
                  }
                  frase
                />
              </Fets>
            </div>
            {data.descripcion.trim() === '' ? null : (
              <p className="pt-8 text-lg leading-[1.5] whitespace-pre-line [text-wrap:pretty]">
                {data.descripcion}
              </p>
            )}
          </div>
        ) : covered ? (
          <>
            <div data-tinta="negre">
              <Tapat event={event} as="h2" className="h-[380px]" />
            </div>
            {surface === 'detail' ? (
              <div className={`pt-9 ${GUTTER}`}>
                <Fets>
                  <Fact label={t('event.facts.where')} value={t('event.teaser.notYet')} unknown />
                  <Fact label={t('event.facts.price')} value={t('event.teaser.notYet')} unknown />
                </Fets>
              </div>
            ) : null}
            <p className={`pt-9 pb-12 text-md text-fg-muted [text-wrap:pretty] ${GUTTER}`}>
              {t('junta.form.previewHiddenFields')}
            </p>
          </>
        ) : surface === 'home' ? (
          <>
            <CartellDe
              as="h2"
              event={event}
              foto={data.coverUrl}
              now={avui.getTime()}
              alt={0.86}
              className="cartell-gran"
            />
            {/* I petit, a mitja amplada: és com es veu quan no és el que ve. */}
            <div className="mur pt-9">
              <CartellDe event={event} foto={data.coverUrl} now={avui.getTime()} alt={1.1} />
            </div>
          </>
        ) : (
          <div
            data-tinta={tintaDe(data.tipo)}
            className="bg-[var(--paper)] pb-12 text-[var(--text)] [--vora:var(--paper)]"
          >
            <CartellFitxa
              as="h2"
              event={event}
              foto={data.coverUrl}
              mine={null}
              left={data.plazas}
              now={avui.getTime()}
            />
            <div className={`flex flex-col gap-9 pt-7 ${GUTTER}`}>
              <Qui
                phase="upcoming"
                faces={[]}
                noms={[]}
                going={0}
                left={data.plazas}
                total={data.plazas}
                waiting={0}
              />
              <FetsDe event={event} />
              {event.teaser === null ? null : (
                <p className="text-2xl leading-[1.3] font-semibold [text-wrap:pretty]">
                  {event.teaser}
                </p>
              )}
              {data.descripcion.trim() === '' ? null : (
                <p className="text-lg leading-[1.5] whitespace-pre-line [text-wrap:pretty]">
                  {data.descripcion}
                </p>
              )}
              {data.transport.trim() === '' ? null : (
                <div>
                  <h2 className="display text-d-xs">{t('event.transport')}</h2>
                  <p className="mt-3 text-lg leading-[1.5] whitespace-pre-line [text-wrap:pretty]">
                    {data.transport}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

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
