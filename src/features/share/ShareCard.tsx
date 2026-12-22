import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { type Card, drawCard } from '@/lib/cards'
import { cardFilename, canShareFiles, shareCard } from '@/lib/share'

/**
 * El botó que fa una targeta i la lliura.
 *
 * Quatre pantalles l'usen, i cap no dibuixa res fins que es prem: un llenç de
 * 1080×1920 més la càrrega d'un tipus de lletra no és quelcom per fer per si de
 * cas, en un mòbil, mentre algú llegeix.
 *
 * L'etiqueta és la confirmació, igual que el botó de compartir de `EventScreen`
 * ja funciona: 2500 ms i sense avís emergent. I diu la veritat sobre quina de
 * les dues coses farà: en un mòbil que no pot compartir fitxers ja diu «desa-la
 * al carret» des del principi, en lloc de prometre un full de compartir i
 * produir una descàrrega.
 *
 * Ningú no publica res més que la persona que ho prem. Val la pena dir-ho en
 * veu alta perquè és la diferència entre això i cada altra app que s'ofereix a
 * publicar en nom teu.
 */

const CONFIRM_MS = 2500

type State = 'idle' | 'working' | 'shared' | 'saved' | 'failed'

export function ShareCard({
  card,
  name,
  text,
  variant = 'solid',
}: {
  /** Es construeix a demanda: es carreguen les fotos i es dibuixa un canvas. */
  readonly card: () => Promise<Card>
  /** Parts del nom de fitxer que algú veurà al seu rodet de fotos. */
  readonly name: readonly string[]
  readonly text?: string
  readonly variant?: 'solid' | 'quiet'
}) {
  const { t } = useTranslation()
  const [state, setState] = useState<State>('idle')
  // Si aquest mòbil pot rebre un fitxer, es decideix abans de la primera
  // pulsació perquè el botó digui la cosa correcta des del principi. Es
  // pregunta una vegada, amb un PNG real: `canShare` inspecciona la càrrega,
  // i un objecte pla rep un no.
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
            : canShare
              ? t('share.card')
              : t('share.download')

  const solid = variant === 'solid'

  return (
    <>
      <button
        type="button"
        disabled={state === 'working'}
        onClick={() => {
          void press()
        }}
        className={
          solid
            ? 'flex min-h-[58px] w-full items-center justify-center gap-6 bg-brand-cta px-8 py-7 text-lg font-bold text-on-brand [text-wrap:balance] disabled:opacity-60'
            : 'flex min-h-[58px] w-full items-center justify-center gap-6 border border-surface-8 bg-surface-2 px-8 py-7 text-md font-bold text-fg [text-wrap:balance] disabled:opacity-60'
        }
      >
        <UpArrow down={!canShare} />
        {label}
      </button>
      <p className="mt-5 text-sm-lo text-fg-muted [text-wrap:pretty]">
        {canShare ? t('share.nothingAuto') : t('share.downloadNote')}
      </p>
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
