import type { CSSProperties } from 'react'

import { brand } from '@/config/brand'

/**
 * El logotip és una màscara tenyida amb el color del fons. La mida mínima és 48 px; no
 * retallar el marc.
 */
export interface LogoProps {
  readonly size: number
  readonly className?: string
}

export function Wordmark({
  size,
  fallbackSize = Math.min(size, 26),
  onBrand = false,
  className = '',
}: LogoProps & {
  readonly fallbackSize?: number
  /** Sobre un camp del color de la marca, on el logotip és crema en tots dos temes. */
  readonly onBrand?: boolean
}) {
  const logo = brand.logo
  if (!logo)
    return (
      <span
        className={`font-display ${onBrand ? 'text-on-brand' : 'text-fg'} [overflow-wrap:anywhere] ${className}`}
        style={{ fontSize: fallbackSize }}
      >
        {brand.shortName}
      </span>
    )
  const ink = Math.max(size, 48)
  const width = (ink * logo.width) / logo.ink
  const cut: CSSProperties & Record<'--mark', string> = {
    '--mark': `url("${logo.src}")`,
    width,
    height: (width * logo.height) / logo.width,
    margin: Math.ceil(ink * 0.06),
  }
  return (
    <span
      role="img"
      aria-label={brand.shortName}
      className={
        'block flex-none [mask:var(--mark)_center/contain_no-repeat] forced-color-adjust-none ' +
        `${onBrand ? 'bg-on-brand' : 'bg-mark'} ${className}`
      }
      style={cut}
    />
  )
}

/** Les simulacions de la pantalla d'inici ja tenen una etiqueta del sistema a part. */
export function LogoMark({ size, className = '' }: LogoProps) {
  return (
    <span
      aria-hidden="true"
      className={`grid flex-none place-items-center overflow-hidden rounded-lg bg-brand-cta text-on-brand ${className}`}
      style={{ width: size, height: size }}
    >
      {brand.logo ? (
        <img src={brand.logo.src} width={size * 0.86} alt="" />
      ) : (
        <span className="font-display" style={{ fontSize: size * 0.25 }}>
          {brand.shortName}
        </span>
      )}
    </span>
  )
}
