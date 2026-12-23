import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/ui/Button/Button'

/** L'app no avisa dels canvis: aquí hi ha el missatge per al grup. */
export function AvisaElGrup({ message }: { readonly message: string }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState<boolean | null>(null)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="mt-4">
      <p className="border-[1.5px] border-[var(--ds-border-input)] bg-surface-1 px-6 py-5 text-md select-all [overflow-wrap:anywhere]">
        {message}
      </p>
      <Button variant="secondary" size="sm" className="mt-4" onClick={() => void copy()}>
        {copied === true ? t('junta.form.copied') : t('junta.form.copyMessage')}
      </Button>
      {copied === false ? (
        <p role="alert" className="mt-3 text-sm font-bold text-warning [text-wrap:pretty]">
          {t('junta.form.copyFailed')}
        </p>
      ) : null}
    </div>
  )
}
