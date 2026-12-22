import type { ReactNode } from 'react'

/** Per a buits i errors. El títol d'error no va en vermell, que és la marca. */
export function Nota({
  titol,
  as: As = 'p',
  children,
  accio,
  alerta = false,
  className = '',
}: {
  readonly titol: string
  readonly as?: 'p' | 'h1' | 'h2'
  readonly children?: ReactNode
  readonly accio?: ReactNode
  /** Ha fallat mentre algú mirava: s'anuncia. */
  readonly alerta?: boolean
  readonly className?: string
}) {
  return (
    <div {...(alerta ? { role: 'alert' as const } : {})} className={`nota-celo ${className}`}>
      <As className="display text-d-sm [overflow-wrap:anywhere] [text-wrap:balance]">{titol}</As>
      {children === undefined ? null : (
        <div className="mt-4 text-base leading-[1.45] text-fg-secondary [text-wrap:pretty]">
          {children}
        </div>
      )}
      {accio === undefined ? null : <div className="mt-7">{accio}</div>}
    </div>
  )
}
