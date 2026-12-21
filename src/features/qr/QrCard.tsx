import QRCode from 'qrcode'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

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

    // The encoder owns the four-module quiet zone. An integer backing scale
    // keeps every module square while CSS sizes the canvas for the viewport.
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
      <div className="flex w-full max-w-[340px] flex-col items-center bg-white">
        {drawError ? (
          <div className="flex aspect-square w-full flex-col items-center justify-center gap-4 px-10 text-center text-md text-[oklch(0.42_0.012_45)] [text-wrap:pretty]">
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

        {name === '' && subtitle === '' ? null : (
          <div className="w-full space-y-3 px-10 pb-9 text-center [overflow-wrap:anywhere]">
            {name === '' ? null : (
              <p className="display text-d-sm text-[oklch(0.18_0.012_25)]">{name}</p>
            )}
            {subtitle === '' ? null : (
              <p className="text-md font-semibold text-[oklch(0.42_0.012_45)]">{subtitle}</p>
            )}
          </div>
        )}
      </div>
      {drawError ? null : children}
    </>
  )
}
