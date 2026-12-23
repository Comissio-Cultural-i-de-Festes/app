import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/ui/Button/Button'
import { Wordmark } from '@/ui/Logo/Logo'
import { Nota } from '@/ui/Nota/Nota'

/** Mentre l'espera té sentit, «Un segon…»; quan no, què passa i un botó. */

export function GateWaiting() {
  const { t } = useTranslation()

  return (
    // Surt al cap d'un moment i no de seguida: gairebé sempre és per a un tros que
    // ja és al mòbil, i una marca que apareix i se'n va és una pampallugada.
    <main className="espera flex min-h-dvh items-center justify-center bg-app">
      <Wordmark size={72} />
      <p role="status" className="sr-only">
        {t('state.loading')}
      </p>
    </main>
  )
}

export function GateUnreachable({
  message,
  onRetry,
  children,
}: {
  readonly message: string
  readonly onRetry: () => void
  /** El que encara es pot fer sense passar la porta. */
  readonly children?: ReactNode
}) {
  const { t } = useTranslation()

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[460px] flex-col justify-center gap-6 bg-app px-[var(--ds-gutter)]">
      <Wordmark size={64} className="mb-2" />
      <Nota
        alerta
        titol={message}
        accio={<Button onClick={onRetry}>{t('actions.retry')}</Button>}
      />
      {children}
    </main>
  )
}
