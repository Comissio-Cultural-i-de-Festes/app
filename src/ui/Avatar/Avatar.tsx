/**
 * La cara d'un soci, o el marcador de ratlles del prototip.
 *
 * Les imatges vénen de Google i s'allotgen allà, així que poden no carregar
 * darrere d'un portal captiu o quan algú ha esborrat la seva foto després
 * d'entrar. Una icona d'imatge trencada en un rànquing de dues-centes files
 * sembla que l'app estigui trencada, així que un error cau al mateix marcador
 * que quan no hi ha cap imatge.
 *
 * Decorativa per defecte: cada avatar d'aquesta app és al costat del nom al
 * qual pertany, i un lector de pantalla que l'anunciï dues vegades és soroll.
 *
 * `src` és o una URL absoluta —la de Google, que és el que hi ha per a tothom
 * que no s'hagi canviat la foto— o un camí del bucket `avatars`, que s'ha de
 * signar. Ho resol `useAvatarUrl` aquí dins i no cada pantalla: n'hi ha
 * vint-i-cinc, i la que s'oblidés de signar ensenyaria el marc trencat.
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
