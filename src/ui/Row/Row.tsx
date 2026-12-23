import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { Chevron } from '@/ui/Chevron/Chevron'

/**
 * La fila que porta a una altra pantalla. Una fila que fa una acció és un `<button>`, sense xebró.
 * Qui necessita `MemberLink` o una silueta compon `ROW`, `RowBody` i `Chevron`.
 */

/** La forma de la fila: la mateixa alçada i la mateixa vora a tot arreu. */
export const ROW = 'flex items-center gap-3 border-b border-surface-4 py-[15px]'

/** Són `<span>` perquè la fila és un `<a>` o un `<button>`. */
export function RowBody({
  title,
  sub,
  truncate = false,
}: {
  readonly title: ReactNode
  readonly sub?: ReactNode
  /** Per a un subtítol que pot ser llarg i no s'ha de menjar la fila. */
  readonly truncate?: boolean
}) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block text-base font-semibold text-fg">{title}</span>
      {sub === undefined || sub === null || sub === '' ? null : (
        <span
          className={`mt-[3px] block text-sm-lo text-fg-muted-lo ${truncate ? 'truncate' : ''}`}
        >
          {sub}
        </span>
      )}
    </span>
  )
}

/** La fila sencera: `to` per a dins de l'app, `href` per a fora. */
export function NavRow({
  to,
  href,
  title,
  sub,
  truncate = false,
  className = '',
}: {
  readonly to?: string
  readonly href?: string
  readonly title: ReactNode
  readonly sub?: ReactNode
  readonly truncate?: boolean
  readonly className?: string
}) {
  const inner = (
    <>
      <RowBody title={title} sub={sub} truncate={truncate} />
      <Chevron />
    </>
  )
  const shape = `${ROW} no-underline ${className}`

  if (href !== undefined) {
    return (
      // `noreferrer` i no només `noopener`: aquests enllaços se'n van a un
      // tercer, i el que se'n va amb ells és de quina pantalla s'ha sortit.
      <a href={href} target="_blank" rel="noreferrer" className={shape}>
        {inner}
      </a>
    )
  }

  return (
    <Link to={to ?? ''} className={shape}>
      {inner}
    </Link>
  )
}
