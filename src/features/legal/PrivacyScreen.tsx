import { useTranslation } from 'react-i18next'

import { brand } from '@/config/brand'

import { LegalSection, LegalShell } from './LegalShell'

/**
 * Escrita a partir de l'esquema: tota migració que toqui una política o un grant s'ha de repassar
 * aquí.
 * El prefix `legal.privacyBody.` va sencer pel test de claus mortes.
 */

interface Apartat {
  readonly id: string
  readonly paragraphs: number
}

const SECTIONS: readonly Apartat[] = [
  { id: 'who', paragraphs: 2 },
  { id: 'identity', paragraphs: 2 },
  { id: 'contact', paragraphs: 1 },
  { id: 'going', paragraphs: 2 },
  { id: 'photos', paragraphs: 3 },
  { id: 'where', paragraphs: 1 },
  { id: 'travel', paragraphs: 2 },
  { id: 'log', paragraphs: 2 },
  { id: 'keep', paragraphs: 2 },
  { id: 'others', paragraphs: 3 },
  { id: 'minors', paragraphs: 2 },
  { id: 'rights', paragraphs: 2 },
  { id: 'changes', paragraphs: 1 },
]

export function PrivacyScreen() {
  const { t } = useTranslation()

  // Es passen tots quatre a cada paràgraf: i18next ignora el que no fa servir.
  const qui = {
    entity: brand.legal.entity === '' ? t('legal.pending') : brand.legal.entity,
    taxId: brand.legal.taxId === '' ? t('legal.pending') : brand.legal.taxId,
    address: brand.legal.address === '' ? t('legal.pending') : brand.legal.address,
    contact: brand.legal.contact === '' ? t('legal.pending') : brand.legal.contact,
  }

  return (
    <LegalShell title={t('legal.privacy')} lead={t('legal.privacyBody.lead')}>
      {SECTIONS.map((apartat) => (
        <LegalSection
          key={apartat.id}
          title={t(`legal.privacyBody.${apartat.id}.title`)}
          paragraphs={Array.from({ length: apartat.paragraphs }, (_, i) =>
            t(`legal.privacyBody.${apartat.id}.p${String(i + 1)}`, qui),
          )}
        />
      ))}
    </LegalShell>
  )
}
