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
 * Targeta blanca encara que l'app sigui fosca: els lectors llegeixen molt millor
 * fosc sobre clar, i un QR invertit costa un segon per persona a la porta.
 */

interface QrCardProps {
  readonly token: string
  readonly name: string
  readonly subtitle?: string
  /**
   * El nom encara ha d'arribar. Se li guarda el lloc amb el que diu la sessió, sense
   * ensenyar-lo perquè pot no ser el del perfil, i el codi no es mou.
   */
  readonly reserva?: string | undefined
  readonly children?: ReactNode
}

export function QrCard(props: QrCardProps) {
  return <QrPass key={props.token} {...props} />
}

function QrPass({ token, name, subtitle = '', reserva, children }: QrCardProps) {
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
      {reserva !== undefined ? (
        <div aria-hidden="true" className="invisible w-[min(100%,48svh)] max-w-[430px]">
          <Titol as="p" text={reserva} alt={0.24} linies={2} />
          <p className="mt-4 text-lg">&nbsp;</p>
        </div>
      ) : name === '' && subtitle === '' ? null : (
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
