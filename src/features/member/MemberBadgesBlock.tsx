import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { Plafo } from '@/features/badges/Plafo'
import { CATALOGUE, isEarned } from '@/features/badges/catalogue'
import { errorKey } from '@/lib/errors'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { fetchMemberBadges, sociKeys } from './api'

/**
 * Només les guanyades: les que falten a un altre no s'ensenyen. El títol es dibuixa
 * d'entrada i un error no es confon amb «cap».
 */
export function MemberBadgesBlock({ userId }: { readonly userId: string }) {
  const { t } = useTranslation()

  const badges = useQuery({
    queryKey: sociKeys.badges(userId),
    queryFn: () => fetchMemberBadges(userId),
  })

  const earned = new Set((badges.data ?? []).map((r) => r.codi))
  const seves = CATALOGUE.filter((card) => isEarned(card, earned))

  if (badges.isPending) {
    return (
      <Skeleton>
        <SkeletonBar w="w-full" h="h-[240px]" />
      </Skeleton>
    )
  }

  if (badges.isError) {
    return (
      <section className="px-[var(--ds-gutter)] pt-9">
        <h2 className="eyebrow">{t('badges.title')}</h2>
        <p role="alert" className="mt-5 text-md font-bold text-error [text-wrap:pretty]">
          {t(errorKey(badges.error))}
        </p>
      </section>
    )
  }

  return (
    <Plafo title={t('badges.title')} count={String(seves.length)} cards={seves} earned={earned}>
      {seves.length === 0 ? (
        <p className="mt-5 text-lg leading-[1.4] [text-wrap:pretty]">{t('member.badges.empty')}</p>
      ) : null}
    </Plafo>
  )
}
