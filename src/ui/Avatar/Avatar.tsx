/**
 * Si la imatge falla o no n'hi ha, les ratlles. Decorativa per defecte. `src` pot ser
 * una URL o un camí d'`avatars`, que se signa aquí.
 */
import { useState } from 'react'

import { useAvatarUrl } from './useAvatarUrl'

export interface AvatarProps {
  readonly src: string | null
  readonly size: number
  /** Vora de marca, per a la fila que ets tu. */
  readonly ring?: boolean
  readonly className?: string
}

export function Avatar({ src, size, ring = false, className = '' }: AvatarProps) {
  const url = useAvatarUrl(src)
  // La URL que ha fallat, no un senyal: una URL signada que es mostra un moment
  // després de caducar falla, i la nova que la substitueix ha de tenir la seva
  // oportunitat.
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const failed = url !== null && url === failedUrl
  const box = { width: size, height: size } as const
  const outline = ring ? 'outline-[1.5px] outline-brand outline-offset-1' : ''

  // `null` mentre se signa vol dir les ratlles un instant i després la cara,
  // que és el que ja passa amb una imatge que tarda. Un esquelet rodó aquí
  // faria parpellejar dues formes en comptes d'una.
  if (url === null || failed) {
    return (
      <span
        aria-hidden="true"
        style={box}
        // `block`, no només un span amb mida: dins d'un pare que no és flex, un span
        // en línia ignora l'amplada i l'alçada del tot i l'avatar s'encongeix a
        // res, cosa que sembla que la dada no s'hagi carregat.
        className={`avatar-placeholder block flex-none ${outline} ${className}`}
      />
    )
  }

  return (
    <img
      src={url}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      // Google els serveix des d'un altre origen; sense això, la petició porta una
      // referència a un tercer a cada fila del rànquing.
      referrerPolicy="no-referrer"
      onError={() => {
        setFailedUrl(url)
      }}
      style={box}
      className={`flex-none rounded-full bg-[var(--ds-bg-avatar)] object-cover ${outline} ${className}`}
    />
  )
}
