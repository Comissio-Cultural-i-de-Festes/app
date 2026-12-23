import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { AvisosEstatsBlock } from './AvisosEstatsBlock'
import { AvisosPendentsBlock } from './AvisosPendentsBlock'
import { AvisosProposatsBlock } from './AvisosProposatsBlock'
import { avisosKeys, fetchProposats } from './avisosApi'
import { Heading } from './Heading'
import { JuntaHeader } from './JuntaHeader'

/** Els que esperen una segona persona, a qui n'hi ha, i els de gent sense compte. */
export function AvisosScreen() {
  const { t } = useTranslation()
  const proposats = useQuery({ queryKey: avisosKeys.proposats(), queryFn: fetchProposats })

  return (
    <main className="min-h-dvh bg-app pb-[calc(var(--ds-safe-bottom)+24px)] lg:mx-auto lg:max-w-[960px]">
      <JuntaHeader viaHistory to="/junta" label={t('junta.back')} title={t('junta.avisos.title')} />
      {/* Sense cap per validar, el bloc no surt. */}
      {proposats.data?.length === 0 ? null : (
        <>
          <Heading title={t('junta.proposats.title')} sub={t('junta.proposats.lede')} />
          <AvisosProposatsBlock />
        </>
      )}
      <Heading title={t('junta.home.estats.title')} />
      <AvisosEstatsBlock />
      <Heading title={t('junta.pendents.title')} sub={t('junta.pendents.lede')} />
      <AvisosPendentsBlock />
    </main>
  )
}
