import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { errorKey } from '@/lib/errors'

import { fetchMemberStreak, sociKeys } from './api'

/**
 * Només número i millor marca: l'avís de ratxa trencada és només per a qui la tenia. Un
 * error es diu; `null` vol dir que ja no és soci.
 */
export function MemberStreakCard({ userId }: { readonly userId: string }) {
  const { t } = useTranslation()

  const streak = useQuery({
    queryKey: sociKeys.streak(userId),
    queryFn: () => fetchMemberStreak(userId),
  })

  // Sense esquelet: gairebé sempre és que no n'hi ha, i una silueta que després
  // s'esfuma és un salt per no res.
  if (streak.isPending) return null

  if (streak.isError) {
    return (
      <section className="px-[var(--ds-gutter)] pt-6">
        <h2 className="eyebrow text-fg">{t('streak.title')}</h2>
        <p role="alert" className="py-8 text-md font-bold text-error [text-wrap:pretty]">
          {t(errorKey(streak.error))}
        </p>
      </section>
    )
  }

  // Un zero no surt, com al perfil propi: la ratxa d'un altre que s'ha acabat no és
  // cosa de ningú més.
  if (streak.data === null || streak.data.actual === 0) return null

  const { actual, millor } = streak.data

  return (
    <section className="px-[var(--ds-gutter)] pt-9">
      <h2 className="eyebrow">{t('streak.title')}</h2>
      <div className="flex items-center gap-7 pt-5">
        <p className="display tabular text-d-lg">{String(actual)}</p>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold [text-wrap:pretty]">
            {t('streak.label', { count: actual })}
          </p>
          <p className="mt-1 text-base text-fg-muted [text-wrap:pretty]">
            {actual === millor
              ? t('member.streak.bestNow')
              : t('member.streak.best', { best: millor })}
          </p>
        </div>
      </div>
    </section>
  )
}
