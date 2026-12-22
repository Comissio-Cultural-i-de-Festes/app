import QRCode from 'qrcode'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Titol } from '@/ui/Cartell/Titol'

/**
 * La targeta blanca amb el codi i el nom.
 *
 * Fora de la pantalla del QR perquè ara també la pinta la porta de la sessió:
 * qui obre l'app amb la sessió caducada i sense cobertura no arriba a la
 * pantalla del QR, i és just qui més la necessita.
 *
 * White card on a dark app on purpose. Scanners read dark-on-light far more
 * reliably, and inverting a QR is the kind of clever that costs you a second
 * per person at the door.
 */

interface QrCardProps {
  readonly token: string
  readonly name: string
  readonly subtitle?: string
  readonly children?: ReactNode
}

export function QrCard(props: QrCardProps) {
  return <QrPass key={props.token} {...props} />
}

function QrPass({ token, name, subtitle = '', children }: QrCardProps) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [drawError, setDrawError] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    let active = true

    // L'encoder es fa càrrec de la zona de silenci de quatre mòduls. Una escala
    // entera de suport manté cada mòdul quadrat mentre el CSS dimensiona el
    // canvas per a la pantalla.
    void QRCode.toCanvas(canvas, token, {
      margin: 4,
      scale: 32,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#ffffff' },
    }).catch(() => {
      if (active) setDrawError(true)
    })

    return () => {
      active = false
    }
  }, [token])

  return (
    <>
      {/* El nom, com un cartell: és el que la porta diu en veu alta. A sobre del codi
          i no a sota, on l'amaga la mà que aguanta el mòbil. */}
      {name === '' && subtitle === '' ? null : (
        <div className="@container w-[min(100%,48svh)] max-w-[430px]">
          {name === '' ? null : (
            <Titol
              as="p"
              text={name}
              alt={0.24}
              linies={2}
              className="text-brand-icon [:root[data-tema=nit]_&]:text-fg"
            />
          )}
          {subtitle === '' ? null : (
            <p className="mt-4 text-lg font-semibold [overflow-wrap:anywhere]">{subtitle}</p>
          )}
        </div>
      )}
      <div className="w-[min(100%,48svh)] max-w-[430px] bg-white outline-[3px] outline-fg">
        {drawError ? (
          <div className="flex aspect-square w-full flex-col items-center justify-center gap-4 px-10 text-center text-md text-[var(--ds-qr-text)] [text-wrap:pretty]">
            <p role="alert">{t('qr.unavailable')}</p>
            <p>{t('qr.fallback')}</p>
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            width={340}
            height={340}
            className="block aspect-square h-auto! w-full! [image-rendering:pixelated]"
            aria-label={t('qr.codeLabel')}
            role="img"
          />
        )}
      </div>
      {drawError ? null : children}
    </>
  )
}
