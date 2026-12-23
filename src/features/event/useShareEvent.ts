import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { formatDateLong } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import type { EventRow } from '@/lib/schema'

import { eventTitle, titleIsHidden } from './title'

/**
 * `navigator.share` si n'hi ha, i si no el porta-retalls; l'etiqueta fa de confirmació.
 */
export function useShareEvent(event: Pick<EventRow, 'id' | 'titulo' | 'starts_at' | 'ubicacion'>) {
  const { t, i18n } = useTranslation()
  const [copied, setCopied] = useState(false)
  // L'enllaç, quan no s'ha pogut copiar i s'ha d'ensenyar.
  const [uncopied, setUncopied] = useState<string | null>(null)

  const send = async (): Promise<void> => {
    const link = `${window.location.origin}/esdeveniment/${event.id}`
    // D'un pla tapat la fitxa diu el dia i prou.
    const lloc = titleIsHidden(event.titulo) ? '' : (event.ubicacion?.trim() ?? '')
    const parts = {
      title: eventTitle(event.titulo),
      quan: formatDateLong(new Date(event.starts_at), toLocale(i18n.resolvedLanguage)),
    }
    const text =
      lloc === ''
        ? t('event.shareTextNoPlace', { ...parts, link })
        : t('event.shareText', { ...parts, lloc, link })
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
