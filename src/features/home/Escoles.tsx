import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ComebackLine } from '@/features/profile/ComebackLine'
import { useComeback } from '@/features/profile/useComeback'
import { Barres } from '@/features/ranking/Barres'
import { formatOrdinal } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import type { Home } from './useHome'

const GUTTER = 'px-[var(--ds-gutter)]'

/** Les escoles, i després tu: el que és de tots passa davant del que és d'un. */
export function Escoles({ home, closed }: { readonly home: Home; readonly closed: boolean }) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const comeback = useComeback(!closed)
  // Fins que arriba tot el que el bloc pot dir hi ha l'esquelet: entrava en tres
  // temps i cada un empenyia el que hi havia a sota. Qui és pendent o s'ha amagat
  // del rànquing no hi surt mai, i per a ell no s'hi reserva res.
  const hidden = home.profile?.hide_from_ranking === true
  if (!closed && !hidden && (home.rankingLoading || comeback.loading)) return <EscolesSkeleton />
  if (!home.me || home.schools.length === 0) return null

  return (
    <section className={`pt-12 pb-10 ${GUTTER}`}>
      <h2 className="display text-d-s">{t('paret.schools')}</h2>
      <p className="mt-3 text-md text-fg-muted">{t('ranking.schoolsPerCap')}</p>
      <div className="mt-6">
        <Barres schools={home.schools} mine={home.profile?.escola ?? null} />
      </div>
      <p className="mt-7 text-lg font-semibold">
        {t('home.rank.you', {
          position: formatOrdinal(home.me.posicio, locale),
          total: home.total,
        })}
        {' · '}
        <span className="tabular">{t('units.points', { count: home.me.punts })}</span>
      </p>
      <Link
        to="/ranquing"
        className="inline-flex min-h-[44px] items-center text-lg font-bold text-fg underline decoration-2 underline-offset-4"
      >
        {t('home.rank.link')}
      </Link>
      {/* Sota el ganxo col·lectiu, el personal: qui fa un mes que no ve. */}
      <ComebackLine />
    </section>
  )
}

function EscolesSkeleton() {
  return (
    <Skeleton className={`pt-12 pb-10 ${GUTTER}`}>
      <SkeletonBar w="w-[64%]" h="h-[30px]" />
      <SkeletonBar w="w-[44%]" h="h-[16px]" className="mt-4" />
      <div className="mt-6 flex flex-col gap-6">
        {['w-full', 'w-[72%]', 'w-[54%]'].map((w) => (
          <div key={w}>
            <SkeletonBar w="w-[48%]" h="h-[27px]" />
            <SkeletonBar w={w} h="h-[14px]" className="mt-2" />
          </div>
        ))}
      </div>
      <SkeletonBar w="w-[52%]" h="h-[20px]" className="mt-8" />
    </Skeleton>
  )
}
