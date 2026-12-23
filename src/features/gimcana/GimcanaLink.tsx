import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { fetchGimcana, gimcanaKeys } from './api'
import { Chevron } from '@/ui/Chevron/Chevron'

/** Només mentre és oberta: abans de la festa no s'hi veu res. */
export function GimcanaLink({
  eventId,
  className = '',
}: {
  readonly eventId: string
  readonly className?: string
}) {
  const { t } = useTranslation()

  const gimcana = useQuery({
    queryKey: gimcanaKeys.one(eventId),
    queryFn: () => fetchGimcana(eventId),
  })

  if (gimcana.data?.estat !== 'oberta') return null
  const { proves, a_la_cua } = gimcana.data
  const done = proves.filter((p) => p.estat === 'validada').length

  return (
    <section className={className}>
      <Link
        to={`/esdeveniment/${eventId}/gimcana`}
        className="flex min-h-[60px] items-center justify-between gap-5 border border-brand-banner-border bg-brand-banner px-8 py-6 text-fg no-underline"
      >
        <span className="min-w-0">
          <span className="block text-md font-bold">{t('gimcana.title')}</span>
          <span className="tabular mt-1 block text-sm-lo text-brand-banner-fg">
            {t('gimcana.linkSub', { done, total: proves.length })}
            {a_la_cua > 0 ? ` · ${t('gimcana.inQueue', { count: a_la_cua })}` : ''}
          </span>
        </span>
        <Chevron />
      </Link>
    </section>
  )
}
