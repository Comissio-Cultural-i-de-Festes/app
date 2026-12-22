import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { fetchRanking, periodBounds, rankingKeys } from '@/features/ranking/api'
import { defaultPeriod, usePeriods } from '@/features/ranking/useRanking'
import { formatOrdinal } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { errorKey } from '@/lib/errors'

/**
 * La mateixa consulta que el Rànquing. Sense desglossament per motiu ni notes. Qui
 * s'amaga o no surt a `ranking_period()` no té bloc.
 */
export function MemberStandingBlock({ userId }: { readonly userId: string }) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)

  const periods = usePeriods()
  const bounds = periodBounds(defaultPeriod(periods.data))
  const ranking = useQuery({
    queryKey: rankingKeys.individual(bounds),
    queryFn: () => fetchRanking(bounds),
    enabled: periods.isSuccess,
  })

  // Un error no és «sense posició»: es mostra, un sol avís per a les dues consultes.
  if (periods.isError || ranking.isError) {
    return (
      <p
        role="alert"
        className="px-[var(--ds-gutter)] pt-8 text-md font-bold text-error [text-wrap:pretty]"
      >
        {t(errorKey(periods.error ?? ranking.error))}
      </p>
    )
  }

  // Mentre no hi hagi resposta no hi ha bloc. Un esquelet de dos números entre
  // la capçalera i la ratxa parpellejaria a cada obertura per una xifra que no
  // és el que la gent ve a buscar aquí.
  if (ranking.data === undefined) return null

  const row = ranking.data.find((r) => r.user_id === userId) ?? null

  if (row === null) {
    return (
      <p className="px-[var(--ds-gutter)] pt-8 text-sm-lo text-fg-muted-lo [text-wrap:pretty]">
        {t('member.standing.hidden')}
      </p>
    )
  }

  return (
    <p className="mt-8 px-[var(--ds-gutter)] text-lg [text-wrap:pretty]">
      <span className="display tabular text-d-md">{row.punts}</span>{' '}
      <span className="font-semibold">
        {t('profile.stats.points')}
        {' · '}
        {t('home.rank.you', {
          position: formatOrdinal(row.posicio, locale),
          total: ranking.data.length,
        })}
      </span>
    </p>
  )
}
