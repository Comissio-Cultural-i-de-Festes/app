import type { CSSProperties } from 'react'

import { parteix } from './lletra'

/**
 * El títol d'un cartell, encaixat a l'amplada. El text sencer hi és per als lectors de pantalla;
 * les línies partides, només per als ulls.
 */
export function Titol({
  as: As = 'span',
  text,
  alt,
  linies,
  className = '',
}: {
  readonly as?: 'h1' | 'h2' | 'h3' | 'span' | 'p'
  readonly text: string
  /** L'alçada volguda del bloc, en part de l'amplada. */
  readonly alt?: number | undefined
  readonly linies?: number
  readonly className?: string
}) {
  return (
    <As className={`titol ${className}`}>
      <span className="sr-only">{text}</span>
      {parteix(text, alt, linies).map((linia, i) => (
        <span
          key={i}
          aria-hidden="true"
          data-accent={linia.accent || undefined}
          style={{ '--em': linia.em } as CSSProperties}
        >
          {linia.text}
        </span>
      ))}
    </As>
  )
}
