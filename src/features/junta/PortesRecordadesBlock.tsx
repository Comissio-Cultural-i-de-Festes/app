import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { eventTitle } from '@/features/event/title'
import { useUserId } from '@/features/session/useUserId'
import { formatTime, formatWeekdayLong } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'

import { portesRecordades } from './portesRecordades'
import { ButtonLink } from '@/ui/Button/Button'

/** Surt quan no se sap quina és la porta, i diu que és desada i de quan. */
export function PortesRecordadesBlock({ className = '' }: { readonly className?: string }) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const userId = useUserId()
  const [recordades] = useState(() => portesRecordades(userId))

  if (recordades === null) return null

  return (
    <section className={`w-full ${className}`}>
      <p className="eyebrow text-fg">
        {t('junta.home.recordades.title', {
          hora: formatTime(new Date(recordades.desat), locale),
          dia: formatWeekdayLong(new Date(recordades.desat), locale),
        })}
      </p>
      <p className="mt-3 text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
        {t('junta.home.recordades.note')}
      </p>
      <ul className="mt-6 flex flex-col gap-7">
        {recordades.portes.map((p) => (
          <li key={p.id}>
            <p className="text-lg font-bold [text-wrap:balance]">{eventTitle(p.titulo)}</p>
            <div className="mt-4 grid grid-cols-2 gap-5">
              <ButtonLink to={`/junta/escaner/${p.id}`}>{t('junta.scan')}</ButtonLink>
              <ButtonLink variant="secondary" to={`/junta/alta/${p.id}`}>
                {t('junta.form.eines.alta.title')}
              </ButtonLink>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
