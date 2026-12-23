import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { EventRow } from '@/lib/schema'

import { eventTitle } from './title'

/**
 * `navigator.share` si n'hi ha, i si no el porta-retalls; l'etiqueta fa de confirmació.
 */
export function useShareEvent(event: Pick<EventRow, 'id' | 'titulo'>) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  // L'enllaç, quan no s'ha pogut copiar i s'ha d'ensenyar.
  const [uncopied, setUncopied] = useState<string | null>(null)

  const send = async (): Promise<void> => {
    const link = `${window.location.origin}/esdeveniment/${event.id}`
    const text = t('event.shareText', { title: eventTitle(event.titulo), link })
    setUncopied(null)
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ text })
        return
      }
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => {
        setCopied(false)
      }, 2500)
    } catch (cause) {
      setCopied(false)
      // Tancar el full de compartir no és cap error.
      if (!(cause instanceof DOMException && cause.name === 'AbortError')) setUncopied(link)
    }
  }

  return { copied, uncopied, share: () => void send() }
}
