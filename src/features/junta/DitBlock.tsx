import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { jaEsDit, queHaPassat } from './dit'

export function DitBlock() {
  const { t } = useTranslation()
  const [dit] = useState(queHaPassat)
  const ref = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    jaEsDit()
    // En tornar enrere el navegador recupera l'alçada on era la portada i no es veuria.
    // Al fotograma següent, que és quan l'alçada ja s'ha recuperat.
    const quadre = requestAnimationFrame(() => ref.current?.scrollIntoView?.({ block: 'center' }))
    return () => cancelAnimationFrame(quadre)
  }, [])
  if (dit === null) return null
  return (
    <p
      ref={ref}
      role="status"
      className="mx-[var(--ds-gutter)] mt-6 flex flex-wrap items-baseline gap-x-5 border-[3px] border-fg px-5 py-4 text-md font-semibold [text-wrap:pretty]"
    >
      <span>{dit.text}</span>
      {dit.to === undefined ? null : (
        <Link to={dit.to} className="font-bold text-fg underline underline-offset-4">
          {t('junta.home.ditLink')}
        </Link>
      )}
    </p>
  )
}
