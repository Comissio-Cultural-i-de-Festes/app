import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { LIMIT_PUNTS, fetchPointsOf, profileScreenKeys } from '@/features/profile/api'
import { LEDGER_ROW } from '@/features/profile/ledger'
import { LedgerRow } from '@/features/profile/LedgerRow'
import { errorKey } from '@/lib/errors'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

/**
 * Fila per fila amb la nota. El total és de totes les files (pot no quadrar amb el
 * rànquing, que és per període) i avisa si arriba a 200. Mateixa clau de cau que el
 * perfil.
 */

export function MemberLedgerBlock({ userId }: { readonly userId: string }) {
  const { t } = useTranslation()

  const points = useQuery({
    queryKey: profileScreenKeys.points(userId),
    queryFn: () => fetchPointsOf(userId),
  })

  const rows = points.data ?? []
  const total = rows.reduce((sum, row) => sum + row.puntos, 0)
  const retallat = rows.length >= LIMIT_PUNTS

  return (
    <section className="pt-10">
      <div className="flex items-baseline justify-between gap-6">
        <h2 className="eyebrow text-fg">{t('junta.soci.ledger.title')}</h2>
        {points.isSuccess ? (
          <p className="tabular text-lg font-extrabold">
            {t('junta.soci.ledger.total', { total })}
          </p>
        ) : null}
      </div>

      {points.isSuccess && rows.length > 0 ? (
        <p className="pt-3 text-sm text-fg-muted [text-wrap:pretty]">
          {retallat
            ? t('junta.soci.ledger.totalCapped', { linies: LIMIT_PUNTS })
            : t('junta.soci.ledger.totalSub')}
        </p>
      ) : null}

      {points.isPending ? (
        <LedgerSkeleton />
      ) : points.isError ? (
        <p role="alert" className="pt-8 text-md font-bold text-error [text-wrap:pretty]">
          {t(errorKey(points.error))}
        </p>
      ) : rows.length === 0 ? (
        <p className="pt-8 text-md text-fg-muted [text-wrap:pretty]">
          {t('junta.soci.ledger.empty')}
        </p>
      ) : (
        <ul className="mt-2">
          {rows.map((row) => (
            <LedgerRow key={row.id} row={row} />
          ))}
        </ul>
      )}
    </section>
  )
}

/** Les classes són les de la fila de debò perquè res no es mogui. */
function LedgerSkeleton() {
  return (
    <Skeleton className="mt-2">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className={LEDGER_ROW}>
          <SkeletonBar w="w-[42px]" h="h-[11px]" className="mt-[2px] flex-none" />
          <div className="min-w-0 flex-1">
            <SkeletonBar w="w-[58%]" h="h-[14px]" />
            <SkeletonBar w="w-[36%]" h="h-[10px]" className="mt-3" />
          </div>
          <SkeletonBar w="w-[30px]" h="h-[14px]" className="mt-[2px] flex-none" />
        </div>
      ))}
    </Skeleton>
  )
}
