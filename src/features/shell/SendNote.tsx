import { useTranslation } from 'react-i18next'

import { errorKey } from '@/lib/errors'
import { useStalled } from '@/lib/useAvailability'

/**
 * La línia sota un botó quan l'enviament no ha arribat: en pausa (sense xarxa), massa lent, o
 * fallat sense xarxa.
 */

export interface SendWords {
  readonly paused: string
  readonly slow: string
  readonly offline: string
}

const SEND_WORDS: SendWords = {
  paused: 'errors.sendPaused',
  slow: 'errors.sendSlow',
  offline: 'errors.sendOffline',
}

export function SendNote({
  send,
  words = SEND_WORDS,
  className = '',
}: {
  readonly send: {
    readonly isPending: boolean
    readonly isPaused: boolean
    readonly error: Error | null
  }
  readonly words?: SendWords
  readonly className?: string
}) {
  const { t } = useTranslation()
  const slow = useStalled(send.isPending && !send.isPaused)

  if (send.isPaused || slow) {
    return (
      <p role="status" className={`text-sm font-bold text-warning [text-wrap:pretty] ${className}`}>
        {t(send.isPaused ? words.paused : words.slow)}
      </p>
    )
  }

  if (send.error === null) return null

  const key = errorKey(send.error)
  return (
    <p role="alert" className={`text-md font-bold text-error [text-wrap:pretty] ${className}`}>
      {t(key === 'errors.offline' ? words.offline : key)}
    </p>
  )
}
