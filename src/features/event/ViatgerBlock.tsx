import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { fetchSummaries, homeKeys } from '@/features/home/api'
import { dayStartIso, summaryOf } from '@/features/home/summary'
import { useUserId } from '@/features/session/useUserId'
import { formatDateLong } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { errorKey } from '@/lib/errors'
import { Button } from '@/ui/Button/Button'
import { Notice } from '@/ui/Notice/Notice'
import { SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { eventKeys, fetchEvent } from './api'
import { esApuntat, esborrenEl } from './viatger'
import { fetchDemanaViatger, fetchMevaMarca, viatgerKeys } from './viatgerApi'

/**
 * El bloc no bloqueja el sí: surt a sota i diu què falta i per què, fins al dia que les
 * dades s'esborren. Mentre no hi ha resum, calla.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

export function ViatgerBlock({
  eventId,
  lloc,
}: {
  readonly eventId: string
  /** `dalt` només pinta si les dades falten; `baix`, tot el que no és això. */
  readonly lloc?: 'dalt' | 'baix' | undefined
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const navigate = useNavigate()
  const userId = useUserId()
  const [now] = useState(() => Date.now())

  const event = useQuery({ queryKey: eventKeys.one(eventId), queryFn: () => fetchEvent(eventId) })
  const desde = dayStartIso(new Date(now))
  const summaries = useQuery({
    queryKey: homeKeys.summaries([eventId], desde),
    queryFn: () => fetchSummaries([eventId], desde),
  })
  const demana = useQuery({
    queryKey: viatgerKeys.demana(eventId),
    queryFn: () => fetchDemanaViatger(eventId),
  })

  const apuntat = esApuntat(summaryOf(summaries.data ?? [], eventId).mine)
  const meves = useQuery({
    queryKey: viatgerKeys.marca(eventId, userId),
    queryFn: () => fetchMevaMarca(eventId, userId),
    enabled: demana.data === true && apuntat,
  })

  // Si el bloc l'ha vist aparèixer —ha dit que sí mirant la pantalla— l'avís
  // s'anuncia; si ja hi era en obrir-la, no. Es desa durant el render la
  // primera vegada que hi ha resposta, que és el patró de React per recordar
  // un valor d'abans sense un efecte.
  const [apuntatEnArribar, setApuntatEnArribar] = useState<boolean | null>(null)
  if (summaries.isSuccess && apuntatEnArribar === null) setApuntatEnArribar(apuntat)

  const e = event.data
  if (demana.data !== true || e == null || !summaries.isSuccess) return null

  const esborren = esborrenEl(e.starts_at, e.ends_at)
  if (esborren.getTime() <= now) return null
  const dia = formatDateLong(esborren, locale)

  const falten = apuntat && meves.data === null
  if (lloc === 'dalt' ? !falten : lloc === 'baix' && falten) return null

  if (!apuntat) {
    return (
      <section className={`pt-9 ${GUTTER}`}>
        <p className="text-sm-lo leading-[1.4] text-fg-muted-lo [text-wrap:pretty]">
          {t('viatger.block.before')}
        </p>
      </section>
    )
  }

  return (
    // A dalt va dins del cartell, que ja posa els marges.
    <section className={lloc === 'dalt' ? '' : `pt-12 ${GUTTER}`}>
      <h2 className={lloc === 'dalt' ? 'eyebrow text-current' : 'eyebrow text-fg'}>
        {t('viatger.block.eyebrow')}
      </h2>

      {meves.isPending ? (
        <SkeletonBar w="w-full" h="h-[96px]" className="mt-6" />
      ) : meves.isError ? (
        <div className="mt-6">
          <p role="alert" className="text-md font-bold text-error [text-wrap:pretty]">
            {t(errorKey(meves.error))}
          </p>
          <button
            type="button"
            onClick={() => void meves.refetch()}
            className="-ml-2 mt-4 inline-flex min-h-[44px] items-center px-2 text-md font-bold text-brand-label"
          >
            {t('actions.retry')}
          </button>
        </div>
      ) : meves.data === null ? (
        <Notice as="div" live={apuntatEnArribar === false} className="mt-6">
          <p className="text-base font-bold text-fg [text-wrap:pretty]">
            {t('viatger.block.missingTitle')}
          </p>
          <p className="mt-3 text-sm text-fg-secondary [text-wrap:pretty]">
            {t('viatger.block.missingBody', { date: dia })}
          </p>
          <Button
            className="mt-7"
            onClick={() => {
              void navigate(`/esdeveniment/${eventId}/viatger`)
            }}
          >
            {t('viatger.block.missingCta')}
          </Button>
        </Notice>
      ) : (
        <Notice as="div" className="mt-6">
          <p className="text-base font-bold [text-wrap:pretty]">{t('viatger.block.doneTitle')}</p>
          <p className="mt-3 text-sm text-fg-secondary [text-wrap:pretty]">
            {t('viatger.block.doneBody', { date: dia })}
          </p>
          <Button
            variant="secondary"
            className="mt-7"
            onClick={() => {
              void navigate(`/esdeveniment/${eventId}/viatger`)
            }}
          >
            {t('viatger.block.doneCta')}
          </Button>
        </Notice>
      )}
    </section>
  )
}
