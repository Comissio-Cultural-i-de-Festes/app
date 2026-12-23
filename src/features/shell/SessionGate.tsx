import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PocketQr } from '@/features/qr/PocketQr'
import { Button } from '@/ui/Button/Button'

import { GateUnreachable } from './Gate'

/**
 * Surt sense cobertura amb la sessió caducada, sovint a la porta: per això ensenya el
 * QR desat.
 */
export function SessionGate({
  message,
  onRetry,
}: {
  readonly message: string
  readonly onRetry: () => void
}) {
  const { t } = useTranslation()
  const [showing, setShowing] = useState(false)

  if (showing) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-9 bg-app px-[var(--ds-gutter)]">
        <PocketQr />
        <button
          type="button"
          onClick={() => {
            setShowing(false)
          }}
          className="min-h-[44px] border-0 bg-transparent px-4 text-lg font-bold text-fg underline decoration-2 underline-offset-4"
        >
          {t('qr.pocketBack')}
        </button>
      </main>
    )
  }

  return (
    <GateUnreachable message={message} onRetry={onRetry}>
      <div className="w-full">
        <Button
          variant="secondary"
          onClick={() => {
            setShowing(true)
          }}
        >
          {t('qr.fromPocket')}
        </Button>
      </div>
    </GateUnreachable>
  )
}
