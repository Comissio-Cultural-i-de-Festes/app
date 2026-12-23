import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { storedUser } from '@/features/session/storedSession'

import { QrCard } from './QrCard'
import { readCachedToken } from './api'

/**
 * El QR desat, per quan no es pot renovar la sessió i no hi ha cobertura. Sense codi, diu què fer.
 */
export function PocketQr() {
  const { t } = useTranslation()
  const [pocket] = useState(() => {
    const user = storedUser()
    const token = user === null ? null : readCachedToken(user.id)
    return token === null || user === null ? null : { token, name: user.name ?? '' }
  })

  if (pocket === null) {
    return (
      <div
        role="status"
        className="max-w-[320px] space-y-3 text-center text-md text-fg-secondary [text-wrap:pretty]"
      >
        <p>{t('qr.noneSaved')}</p>
        <p>{t('qr.fallback')}</p>
      </div>
    )
  }

  return (
    <QrCard token={pocket.token} name={pocket.name}>
      <div className="max-w-[300px] space-y-3 text-center text-md text-fg-muted [text-wrap:pretty]">
        <p>{t('qr.howTo')}</p>
        <p>{t('qr.fallback')}</p>
      </div>
    </QrCard>
  )
}
