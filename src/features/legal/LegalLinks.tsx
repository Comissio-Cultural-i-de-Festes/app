import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { PRIVACY_PATH, TERMS_PATH } from '@/App'

/** També a la porta i a l'alta: han de ser llegibles abans de donar el telèfon, sense sessió. */
export function LegalLinks({ className = '' }: { readonly className?: string }) {
  const { t } = useTranslation()

  return (
    <p className={`text-sm-lo text-fg-muted-lo [text-wrap:pretty] ${className}`}>
      <Link
        to={PRIVACY_PATH}
        className="inline-block py-[15px] text-fg-muted underline-offset-2 hover:underline"
      >
        {t('legal.privacy')}
      </Link>
      <span aria-hidden="true"> · </span>
      <Link
        to={TERMS_PATH}
        className="inline-block py-[15px] text-fg-muted underline-offset-2 hover:underline"
      >
        {t('legal.terms')}
      </Link>
    </p>
  )
}
