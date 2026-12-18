import { brand } from '@/config/brand'

/**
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
  className = '',
}: LogoProps & { readonly fallbackSize?: number }) {
  const logo = brand.logo
  if (!logo)
    return (
      <span
        className={`font-display text-fg [overflow-wrap:anywhere] ${className}`}
        style={{ fontSize: fallbackSize }}
      >
        {brand.shortName}
      </span>
    )
  const ink = Math.max(size, 48)
  const width = (ink * logo.width) / logo.ink
  return (
    <img
      src={logo.src}
      alt={brand.shortName}
      width={logo.width}
      height={logo.height}
      className={`block max-w-none flex-none ${className}`}
      style={{ width, height: 'auto', margin: Math.ceil(ink * 0.06) }}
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
