import { useQueryClient } from '@tanstack/react-query'
import { Component, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { type JuntaHomeData, juntaHomeKeys } from '@/features/junta/homeApi'
import { JuntaStringsUnavailable, juntaStrings } from '@/i18n/junta'

import { isMissingChunk } from './missingChunk'

/**
 * Una pantalla de junta que no és a la precache, sense xarxa: es diu aquí, sense recarregar, perquè
 * recarregar perdria el perfil i el camí a l'escàner. Els textos de la junta hi van a parar també
 * amb xarxa (wifi sense internet). La resta d'errors puja fins a la xarxa de sota.
 */

interface State {
  readonly error: { readonly value: unknown } | null
}

export class JuntaScreenBoundary extends Component<{ readonly children: ReactNode }, State> {
  override state: State = { error: null }

  static getDerivedStateFromError(error: unknown): State {
    return { error: { value: error } }
  }

  override componentDidCatch(error: unknown): void {
    if (error instanceof JuntaStringsUnavailable) juntaStrings.forgetFailures()
  }

  override render(): ReactNode {
    const { error } = this.state
    if (error === null) return this.props.children
    if (error.value instanceof JuntaStringsUnavailable) return <NeedsSignal />
    if (!isMissingChunk(error.value) || navigator.onLine) throw error.value
    return <NeedsSignal />
  }
}

function NeedsSignal() {
  const { t } = useTranslation()
  // De la memòria cau: sense xarxa no hi ha res a preguntar.
  const porta = useQueryClient().getQueryData<JuntaHomeData>(juntaHomeKeys.home())?.porta ?? null

  return (
    <main className="flex min-h-dvh flex-col justify-center gap-6 bg-app px-[var(--ds-gutter)]">
      <p role="alert" className="text-lg font-bold text-error [text-wrap:pretty]">
        {t('junta.needsSignalTitle')}
      </p>
      <p className="text-base text-fg-secondary [text-wrap:pretty]">{t('junta.needsSignalBody')}</p>
      {porta === null ? null : (
        <Link
          to={`/junta/escaner/${porta.id}`}
          className="flex min-h-[62px] items-center justify-center bg-brand-cta px-6 text-xl font-bold text-on-brand no-underline [text-wrap:balance]"
        >
          {t('junta.scan')}
        </Link>
      )}
      <Link
        to="/junta"
        className="flex min-h-[44px] items-center justify-center px-4 text-md font-bold text-brand-label no-underline [text-wrap:balance]"
      >
        {t('junta.needsSignalBack')}
      </Link>
    </main>
  )
}
