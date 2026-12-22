import { useState } from 'react'

import { useAvatarUrl } from './useAvatarUrl'

/**
 * La cara, gran i quadrada, al costat del nom.
 *
 * Com la foto d'un cartell i no com la d'un compte. Als perfils i prou: en una
 * llista de quaranta, la rodona es troba abans.
 */
export function Retrat({
  src,
  className = '',
}: {
  readonly src: string | null
  readonly className?: string
}) {
  const url = useAvatarUrl(src)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  if (url === null || url === failedUrl) {
    return (
      <span
        aria-hidden="true"
        className={`block bg-[var(--ds-bg-avatar)] [background-image:var(--ds-pattern-avatar)] ${className}`}
      />
    )
  }
  return (
    <img
      src={url}
      alt=""
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => {
        setFailedUrl(url)
      }}
      className={`block bg-[var(--ds-bg-avatar)] object-cover ${className}`}
    />
  )
}
