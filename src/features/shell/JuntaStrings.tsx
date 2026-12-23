import { type ReactNode, use } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { juntaStrings } from '@/i18n/junta'

import { isDoorPath } from './doorRoutes'

/**
 * Les pantalles d'escriptori de la junta carreguen els textos a part (`build/localeSplit.ts`) i
 * suspenen fins que arriben. Les de la porta (`doorRoutes.ts`) els porten dins: han de funcionar
 * sense cobertura.
 */
export function JuntaStrings({ children }: { readonly children: ReactNode }) {
  const { pathname } = useLocation()
  if (isDoorPath(pathname)) return children
  return <Waiting>{children}</Waiting>
}

function Waiting({ children }: { readonly children: ReactNode }) {
  const { i18n } = useTranslation()
  use(juntaStrings(i18n, i18n.resolvedLanguage ?? i18n.language))
  return children
}
