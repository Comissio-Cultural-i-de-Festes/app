import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { jaEsDit, queHaPassat } from './dit'

export function DitBlock() {
  const { t } = useTranslation()
  const [dit] = useState(queHaPassat)
  useEffect(jaEsDit, [])
  if (dit === null) return null
  return (
    <p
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
