import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import type { EventRow } from '@/lib/schema'
import { useUserId } from '@/features/session/useUserId'
import { Avatar } from '@/ui/Avatar/Avatar'
import { Cadires } from '@/ui/Guarnit/Cadires'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { fetchRoster, meetingKeys } from './meetingApi'

/**
 * Es veu qui no hi va i només hi ha dos botons: en una reunió petita un «potser» no
 * decideix res. Els punts els dona tancar-la.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

/** Qui hi serà, amb les cares i el recompte. */
export function MeetingRoster({ event }: { readonly event: EventRow }) {
  const { t } = useTranslation()
  const jo = useUserId()

  const roster = useQuery({
    queryKey: meetingKeys.roster(event.id),
    queryFn: () => fetchRoster(event.id),
  })

  if (roster.isPending) {
    return (
      <Skeleton className={`pt-9 ${GUTTER}`}>
        <div className="flex items-center gap-5">
          <SkeletonBar w="w-[34px]" h="h-[34px]" className="flex-none rounded-round" />
          <SkeletonBar w="w-[46%]" h="h-[14px]" />
        </div>
      </Skeleton>
    )
  }

  const rows = roster.data ?? []
  if (rows.length === 0) return null

  // La llista dels que no van només es dibuixa amb grups petits; es decideix per la
  // mida, no per l'àmbit.
  const byName = rows.length <= 12

  const closed = event.tancada_at !== null
  // Tancada, el que compta és qui hi era; oberta, qui ha dit que hi serà.
  const counted = closed
    ? rows.filter((r) => r.estado === 'asistio')
    : rows.filter((r) => r.estado === 'asistio' || r.estado === 'si')

  return (
    <section className={`pt-9 ${GUTTER}`}>
      <div className="flex items-center gap-5">
        <div className="flex items-center">
          {counted.slice(0, 5).map((row, index) => (
            <span
              key={row.user_id}
              className="relative rounded-full border-2 border-app [box-sizing:content-box]"
              style={{ marginLeft: index === 0 ? 0 : -11, zIndex: 5 - index }}
            >
              <Avatar src={row.avatar_url} size={36} />
            </span>
          ))}
        </div>
        <p className="flex-1 text-md font-bold text-fg-secondary [text-wrap:pretty]">
          {t(closed ? 'meeting.were' : 'meeting.willBe', {
            quants: counted.length,
            total: rows.length,
          })}
        </p>
      </div>

      {/* Amb tota la comi convocada només recompte i cares: la llista sencera
          serien centenars de línies. */}
      {closed ? null : (
        <Cadires
          gent={counted.filter((r) => r.user_id !== jo).length}
          jo={counted.some((r) => r.user_id === jo)}
        />
      )}
      {byName ? (
        <ul className="mt-7">
          {rows.map((row) => (
            <li
              key={row.user_id}
              className="flex min-h-[52px] items-center gap-5 border-b border-surface-4 py-5"
            >
              <Avatar src={row.avatar_url} size={36} />
              <span className="min-w-0 flex-1 truncate text-base font-semibold">{row.nombre}</span>
              <span
                className={
                  'flex-none text-sm-lo font-bold ' +
                  (row.estado === 'asistio'
                    ? 'text-success'
                    : row.estado === 'si'
                      ? 'text-fg-secondary'
                      : row.estado === 'no'
                        ? 'text-warning-deep'
                        : 'text-fg-muted-lo')
                }
              >
                {row.estado === 'asistio'
                  ? t('meeting.wasThere')
                  : row.estado === 'si'
                    ? t('meeting.yes')
                    : row.estado === 'no'
                      ? t('meeting.no')
                      : t('meeting.noAnswer')}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

/** L'acta és NULL fins que es tanca la reunió. */
export function MeetingActa({ event }: { readonly event: EventRow }) {
  const { t } = useTranslation()
  const acta = event.acta

  if (acta !== null && acta.trim() !== '') {
    return (
      <section className={`pt-12 ${GUTTER}`}>
        <h2 className="eyebrow text-fg">{t('meeting.acta')}</h2>
        <p className="mt-6 text-base leading-[1.45] text-fg-secondary [text-wrap:pretty]">{acta}</p>
      </section>
    )
  }

  // Tancada i sense acta no hi ha res a mostrar, així que el bloc no es dibuixa.
  if (event.tancada_at !== null) return null

  return (
    <section className={`pt-12 ${GUTTER}`}>
      <h2 className="eyebrow text-fg">{t('meeting.acta')}</h2>
      <div className="mt-5 border border-dashed border-[var(--ds-border-input)] bg-surface-1 px-9 py-8">
        <p className="text-md leading-[1.4] text-fg-muted [text-wrap:pretty]">
          {t('meeting.actaEmpty')}
        </p>
      </div>
    </section>
  )
}
