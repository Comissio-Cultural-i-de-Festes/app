import { useTranslation } from 'react-i18next'

import { AvisTipusBlock } from './AvisTipusBlock'
import { JuntaHeader } from './JuntaHeader'
import { ScaleBlock } from './ScaleBlock'

const GUTTER = 'px-[var(--ds-gutter)]'

export function ScaleScreen() {
  const { t } = useTranslation()
  return (
    <main className="min-h-dvh bg-app pb-[calc(var(--ds-safe-bottom)+32px)] lg:mx-auto lg:max-w-[960px]">
      <JuntaHeader
        viaHistory
        to="/junta"
        label={t('junta.back')}
        title={t('junta.config.scale.title')}
        senseTornar
      />
      <div className={`pt-8 ${GUTTER}`}>
        <ScaleBlock />
        <AvisTipusBlock />
      </div>
    </main>
  )
}
