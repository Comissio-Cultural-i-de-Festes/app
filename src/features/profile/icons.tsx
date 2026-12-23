/**
 * Les icones del full de la foto, amb el traç de les de la barra de pestanyes i sense detall fi.
 */

interface IconProps {
  readonly size?: number
  readonly className?: string
}

/** El cercle va pintat del color del botó perquè no es vegi el cos a través. */
export function CameraIcon({ size = 21, className = '' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      className={`block fill-current ${className}`}
    >
      <rect x="2.5" y="7" width="19" height="13" rx="1.6" />
      <path d="M8.6 7 10 4.2h4L15.4 7z" />
      <circle cx="12" cy="13.5" r="3.6" className="fill-[var(--ds-brand-cta)]" />
    </svg>
  )
}

/** La galeria: dues fotos, una a sobre de l'altra. La mateixa del DiptricMark. */
export function GalleryIcon({ size = 21, className = '' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      className={`block fill-current ${className}`}
    >
      <rect x="3" y="5" width="8.2" height="14" rx="1" />
      <rect
        x="14.2"
        y="6"
        width="6.8"
        height="12"
        rx="1"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
    </svg>
  )
}
