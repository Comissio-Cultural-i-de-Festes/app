import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { type Card, drawCard } from '@/lib/cards'
import { cardFilename, canShareFiles, shareCard } from '@/lib/share'
import { Button } from '@/ui/Button/Button'

/**
 * No es dibuixa res fins que es prem. L'etiqueta diu des del principi si es compartirà
 * o es baixarà.
 */

const CONFIRM_MS = 2500

type State = 'idle' | 'working' | 'shared' | 'saved' | 'failed'

export function ShareCard({
  card,
  name,
  text,
  label: que,
  variant = 'solid',
}: {
  /** Es construeix a demanda: es carreguen les fotos i es dibuixa un canvas. */
  readonly card: () => Promise<Card>
  /** Parts del nom de fitxer que algú veurà al seu rodet de fotos. */
  readonly name: readonly string[]
  readonly text?: string
  /** El que diu el botó en repòs, quan «Comparteix-la» no s'entendria. */
  readonly label?: string
  readonly variant?: 'solid' | 'quiet'
}) {
  const { t } = useTranslation()
  const [state, setState] = useState<State>('idle')
  // `canShare` es prova amb un PNG real: un objecte pla rep un no.
  const [canShare] = useState(() =>
    canShareFiles(
      new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }),
      'probe.png',
    ),
  )
  const timer = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
    },
    [],
  )

  const settle = (next: State) => {
    setState(next)
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      setState('idle')
    }, CONFIRM_MS)
  }

  const press = async () => {
    setState('working')
    try {
      const blob = await drawCard(await card())
      const outcome = await shareCard(blob, cardFilename(name), text)
      // Cancel·lar no és ni un fracàs ni un èxit: el full s'ha obert i la persona
      // l'ha tancat. Torna directament al botó que ha premut.
      if (outcome === 'cancelled') setState('idle')
      else settle(outcome === 'shared' ? 'shared' : outcome === 'saved' ? 'saved' : 'failed')
    } catch {
      settle('failed')
    }
  }

  const label =
    state === 'working'
      ? t('share.making')
      : state === 'shared'
        ? t('share.shared')
        : state === 'saved'
          ? t('share.saved')
          : state === 'failed'
            ? t('share.failed')
            : (que ?? t(canShare ? 'share.card' : 'share.download'))

  return (
    <>
      <Button
        variant={variant === 'solid' ? 'primary' : 'secondary'}
        className="gap-6"
        disabled={state === 'working'}
        onClick={() => {
          void press()
        }}
      >
        <UpArrow down={!canShare} />
        {label}
      </Button>
      {canShare ? null : (
        <p className="mt-5 text-sm-lo text-fg-muted [text-wrap:pretty]">
          {t('share.downloadNote')}
        </p>
      )}
    </>
  )
}

/** La icona pròpia dels dibuixos: cap fora del mòbil, o cap a dins. */
function UpArrow({ down }: { readonly down: boolean }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className="flex-none"
    >
      <path d="M10 2.5v11" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path
        d={down ? 'M5.5 9 10 13.5 14.5 9' : 'M5.5 7 10 2.5 14.5 7'}
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M3.5 12.5v4a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-4"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  )
}
