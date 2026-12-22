import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { EventRow } from '@/lib/schema'

import { eventTitle } from './title'

/**
 * Passing an event on to somebody.
 *
 * The way an event actually spreads is one person sending a link into a group
 * chat, and from an installed app there is no address bar to copy.
 *
 * `navigator.share` where it exists — on an installed iPhone it opens the
 * system sheet with WhatsApp first, which is where this is going anyway — and
 * the clipboard where it does not. The label is the confirmation, the same as
 * the invitation code's copy button, because a toast on a screen somebody is
 * about to leave is a toast nobody reads.
 */
export function useShareEvent(event: Pick<EventRow, 'id' | 'titulo'>) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)

  const send = async (): Promise<void> => {
    const link = `${window.location.origin}/esdeveniment/${event.id}`
    const text = t('event.shareText', { title: eventTitle(event.titulo), link })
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
    } catch {
      // The share sheet was dismissed, or the clipboard was refused. Neither
      // is a failure worth a message: nothing was lost and the person is
      // looking at the thing they wanted to send.
      setCopied(false)
    }
  }

  return { copied, share: () => void send() }
}
