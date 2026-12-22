import type { CSSProperties } from 'react'

import { brand } from '@/config/brand'

/**
 * THE MARK IS A MASK, NOT A PICTURE. The artwork ships once, in cream, for the
 * cards that are painted on a canvas; here its shape is cut out of whatever
 * colour the ground asks for: red on the paper of the day, cream at night and on
 * a red field. That is how the manual uses it, and it saves a second file.
 *
 * In Wordmark, size is the desired painted width (minimum 48 px for COMI)
 * or the fallback text size (capped at 26 px). Keep the original framing and complete the
 * clear space outside the image, including when a neighbouring label wraps.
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
  /** On a field of the brand colour, where the mark is cream in both themes. */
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

/** Home-screen simulations already have a separate OS label. */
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
