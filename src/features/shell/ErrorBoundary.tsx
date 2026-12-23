import { Component, type ErrorInfo, type ReactNode } from 'react'

import i18n from '@/i18n'
import { Button } from '@/ui/Button/Button'
import { Wordmark } from '@/ui/Logo/Logo'
import { Nota } from '@/ui/Nota/Nota'

import { isMissingChunk } from './missingChunk'

/**
 * Per al tros `lazy()` que falta després d'un desplegament: recarrega un sol cop
 * (`sessionStorage`) i mai sense xarxa, on només perdria la memòria.
 */

const RELOADED = 'comi.chunk.reloaded'

interface State {
  readonly failed: boolean
  readonly stale: boolean
  readonly offline: boolean
}

export class ErrorBoundary extends Component<{ readonly children: ReactNode }, State> {
  override state: State = { failed: false, stale: false, offline: false }

  static getDerivedStateFromError(error: unknown): State {
    const missing = isMissingChunk(error)
    return { failed: true, stale: missing, offline: missing && !navigator.onLine }
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    // Només consola: un servei d'errors seria un tercer més a la política de privadesa.
    console.error('[comi] render error', error, info.componentStack)

    if (isMissingChunk(error) && navigator.onLine && sessionStorage.getItem(RELOADED) === null) {
      sessionStorage.setItem(RELOADED, '1')
      window.location.reload()
    }
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children

    const { stale, offline } = this.state
    const title = i18n.t(
      offline ? 'crash.offlineTitle' : stale ? 'crash.staleTitle' : 'crash.title',
    )
    const body = i18n.t(offline ? 'crash.offlineBody' : stale ? 'crash.staleBody' : 'crash.body')

    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-[460px] flex-col justify-center gap-8 bg-app px-[var(--ds-gutter)]">
        <Wordmark size={64} />
        <Nota
          as="h1"
          titol={title}
          accio={
            <Button
              onClick={() => {
                sessionStorage.removeItem(RELOADED)
                window.location.reload()
              }}
            >
              {offline ? i18n.t('actions.retry') : i18n.t('crash.reload')}
            </Button>
          }
        >
          {body}
        </Nota>
      </main>
    )
  }
}
