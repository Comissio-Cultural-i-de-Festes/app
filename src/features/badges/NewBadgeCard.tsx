import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useUserId } from '@/features/session/useUserId'

import { badgeKeys, fetchMyBadges } from './api'
import { cardOf } from './catalogue'
import { Dibuix } from './Plafo'

/** A la porta només porta cap al perfil, i d'un en un encara que n'hi hagi més. */
export function NewBadgeCard() {
  const { t } = useTranslation()
  const userId = useUserId()
  const badges = useQuery({ queryKey: badgeKeys.mine(userId), queryFn: fetchMyBadges })

  const rows = badges.data ?? []
  const newest = rows.find((b) => b.nova)
  const card = newest === undefined ? null : cardOf(newest.codi)
  if (card === null) return null

  return (
    <Link
      to="/perfil"
      className="mt-7 flex items-center gap-7 bg-surface-3 px-7 py-7 text-fg no-underline"
    >
      <span data-motion-moment="pop" className="w-[84px] flex-none">
        <Dibuix card={card} earned={new Set(rows.map((row) => row.codi))} className="w-full" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="display block text-d-sm [text-wrap:balance]">{t('badges.new')}</span>
        <span className="mt-2 block text-base [text-wrap:pretty]">
          {t(`badges.${card.key}.title`)}
        </span>
        <span className="mt-3 block text-lg font-bold underline decoration-2 underline-offset-4">
          {t('badges.stick')}
        </span>
      </span>
    </Link>
  )
}
