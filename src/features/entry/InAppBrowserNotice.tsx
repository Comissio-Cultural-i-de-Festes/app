import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { androidChromeIntent, isAndroid } from '@/lib/platform'
import { Button, ButtonLink } from '@/ui/Button/Button'
import { Notice } from '@/ui/Notice/Notice'

/**
 * Què diu la porta en lloc del botó de Google, dins del navegador d'una altra app.
 *
 * L'enllaç és la pàgina tal com està ara mateix, amb query i tot: el codi de la
 * invitació va a `?codi=`, i una còpia que l'hagués perdut enviaria algú a la
 * porta de «demana accés» davant de la qual ja l'havien convidat. El hash se'n
 * va, perquè aquí ningú no el llegeix i una URL d'intent no en pot portar cap.
 *
 * Android obté un botó que demana Chrome. iOS no té cap equivalent que funcioni
 * (un esquema `x-safari-https://` és mort en les webviews actuals), així que
 * allà fan la feina les paraules i el botó de copiar, i el botó de copiar ha
 * de demostrar que ha funcionat: l'etiqueta es converteix en la confirmació, i
 * quan el portapapers es rebutja l'enllaç es mostra en un camp que es selecciona
 * sol, que és l'única alternativa que no pot fallar.
 */

function currentLink(): string {
  const url = new URL(window.location.href)
  url.hash = ''
  return url.toString()
}

/**
 * Primer l'API Clipboard asíncrona; si falla, el vell `execCommand` sobre un
 * textarea de mentida, que les webviews incrustades respecten més sovint que
 * exposar `navigator.clipboard`. Només quan fallen les dues, la persona rep el
 * camp per copiar a mà.
 */
async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Cau al camí antic.
  }
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  try {
    area.focus()
    area.setSelectionRange(0, text.length)
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    area.remove()
  }
}

export function InAppBrowserNotice({ className = '' }: { readonly className?: string }) {
  const { t } = useTranslation()
  const link = currentLink()
  const android = isAndroid()
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  async function copyLink(): Promise<void> {
    clearTimeout(timer.current)
    if (await writeClipboard(link)) {
      setCopy('copied')
      timer.current = setTimeout(() => {
        setCopy('idle')
      }, 2500)
    } else {
      // No es reintenta: l'enllaç ja és a la pantalla.
      setCopy('failed')
    }
  }

  return (
    <div className={className}>
      <Notice as="div" size="default">
        <h2 className="text-lg font-bold text-fg">{t('entry.inApp.title')}</h2>
        <p className="mt-3 text-md text-fg-secondary [text-wrap:pretty]">{t('entry.inApp.body')}</p>
      </Notice>

      <div className="mt-6 flex flex-col gap-[10px]">
        {android && (
          <>
            <ButtonLink href={androidChromeIntent(link)} size="lg">
              {t('entry.inApp.androidCta')}
            </ButtonLink>
            <p className="text-sm text-fg-muted [text-wrap:pretty]">
              {t('entry.inApp.androidHint')}
            </p>
          </>
        )}
        <Button
          type="button"
          size="lg"
          variant={android ? 'secondary' : 'primary'}
          onClick={() => void copyLink()}
        >
          {copy === 'copied' ? t('entry.inApp.copied') : t('entry.inApp.copy')}
        </Button>
        {!android && (
          <p className="text-md text-fg-secondary [text-wrap:pretty]">{t('entry.inApp.ios')}</p>
        )}
      </div>

      <p role="status" className="sr-only">
        {copy === 'copied' ? t('entry.inApp.copied') : ''}
      </p>

      {copy === 'failed' && (
        <div className="mt-3">
          <p role="alert" className="text-md font-bold text-error [text-wrap:pretty]">
            {t('entry.inApp.copyFailed')}
          </p>
          <input
            readOnly
            value={link}
            aria-label={t('entry.inApp.linkLabel')}
            onFocus={(e) => {
              e.currentTarget.setSelectionRange(0, link.length)
            }}
            className="mt-3 min-h-[44px] w-full border-[1.5px] border-[var(--ds-border-input)] bg-surface-1 px-7 text-md text-fg"
          />
        </div>
      )}
    </div>
  )
}
