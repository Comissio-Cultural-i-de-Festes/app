import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useBack } from '@/lib/useBack'

/**
 * Les pantalles de junta no tenen barra de pestanyes: cadascuna porta la seva fletxa.
 */
/* A `--ds-sticky-top` perquè la banda de pendent no tapi el títol. */
export function JuntaHeader({
  to,
  label,
  title,
  aside,
  senseTornar = false,
  className = '',
  viaHistory = false,
}: {
  readonly to: string
  readonly label: string
  readonly title?: string
  readonly aside?: ReactNode
  /** A partir de `lg`, on `JuntaNav` ja porta a `/junta`, sense la fletxa. */
  readonly senseTornar?: boolean
  /** Per amagar-la sencera on la pantalla ja pinta el seu títol. */
  readonly className?: string
  /** Torna per l'historial i només fa servir `to` si no n'hi ha, per no fer bucles. */
  readonly viaHistory?: boolean
}) {
  const { onClick } = useBack(to)
  return (
    <header
      className={`sticky top-[var(--ds-sticky-top)] z-20 border-b border-surface-5 bg-app px-[var(--ds-gutter)] pt-[max(calc(var(--ds-safe-top)+4px),12px)] pb-4 ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <Link
          to={to}
          onClick={viaHistory ? onClick : undefined}
          className={`-ml-2 flex min-h-[44px] items-center gap-1 px-2 text-md font-bold text-fg-muted no-underline ${senseTornar ? 'lg:hidden' : ''}`}
        >
          <span aria-hidden="true" className="text-lg">
            ‹
          </span>
          {label}
        </Link>
        {aside}
      </div>
      {title === undefined ? null : (
        <h1 className="display mt-1 text-d-md [text-wrap:balance]">{title}</h1>
      )}
    </header>
  )
}
