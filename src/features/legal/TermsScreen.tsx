import { useTranslation } from 'react-i18next'

import { LegalSection, LegalShell } from './LegalShell'

/** Les normes que l'app ja aplica. La moderació no promet cap termini. */

interface Apartat {
  readonly id: string
  readonly paragraphs: number
}

const SECTIONS: readonly Apartat[] = [
  { id: 'what', paragraphs: 1 },
  { id: 'who', paragraphs: 1 },
  { id: 'you', paragraphs: 3 },
  { id: 'points', paragraphs: 2 },
  { id: 'junta', paragraphs: 1 },
  { id: 'moderation', paragraphs: 3 },
  { id: 'stop', paragraphs: 1 },
  { id: 'noguarantee', paragraphs: 1 },
]

export function TermsScreen() {
  const { t } = useTranslation()

  return (
    <LegalShell title={t('legal.terms')} lead={t('legal.termsBody.lead')}>
      {SECTIONS.map((apartat) => (
        <LegalSection
          key={apartat.id}
          title={t(`legal.termsBody.${apartat.id}.title`)}
          paragraphs={Array.from({ length: apartat.paragraphs }, (_, i) =>
            t(`legal.termsBody.${apartat.id}.p${String(i + 1)}`),
          )}
        />
      ))}
    </LegalShell>
  )
}
