import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { EventRow } from '@/lib/schema'

import { eventTitle } from './title'

/**
 * Passar un esdeveniment a algú més.
 *
 * La manera com un esdeveniment es propaga de veritat és que una persona envia
 * un enllaç a un grup de xat, i des d'una app instal·lada no hi ha barra
 * d'adreces per copiar.
 *
 * `navigator.share` allà on existeix (en un iPhone instal·lat obre la fulla del
 * sistema amb WhatsApp al davant, que és on va això de totes maneres), i el
 * portapapers allà on no. L'etiqueta és la confirmació, igual que el botó de
 * copiar del codi d'invitació, perquè un avís en una pantalla que algú està a
 * punt de deixar és un avís que ningú no llegeix.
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
      // La fulla de compartir s'ha tancat, o el portapapers s'ha rebutjat. Cap de
      // les dues coses és un error que valgui la pena mostrar: no s'ha perdut res,
      // i la persona mira el que volia enviar.
      setCopied(false)
    }
  }

  return { copied, share: () => void send() }
}
