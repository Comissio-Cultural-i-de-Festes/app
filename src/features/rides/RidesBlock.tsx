import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useUserId } from '@/features/session/useUserId'
import { Avatar } from '@/ui/Avatar/Avatar'

import { fetchRides, rideKeys } from './api'
import { NavRow } from '@/ui/Row/Row'

/**
 * El camí cap als cotxes, des de l'esdeveniment.
 *
 * Els cotxes no són una pestanya: només existeixen per a esdeveniments als
 * quals algú ha d'arribar conduint, i obren una pantalla pròpia perquè tres
 * cotxes amb les seves cares no caben sota una descripció.
 *
 * Aquí hi va el mínim que fa que algú toqui: quants cotxes, quants seients, i
 * una filera de cares perquè es llegeixi com a gent i no com a logística. La
 * resta és a un toc de distància.
 */

const GUTTER = 'px-[var(--ds-gutter)]'
const FACES = 6

export function RidesBlock({ eventId }: { readonly eventId: string }) {
  const { t } = useTranslation()
  const meId = useUserId()

  const rides = useQuery({
    queryKey: rideKeys.list(eventId),
    queryFn: () => fetchRides(eventId),
    enabled: eventId !== '',
  })

  const rows = rides.data ?? []
  const seats = rows.flatMap((r) => r.seats)
  const riding = rows.length + seats.length
  const free = rows.reduce((n, r) => n + Math.max(0, r.places - r.seats.length), 0)
  const iAmIn = rows.some((r) => r.driver_id === meId) || seats.some((s) => s.user_id === meId)

  const faces = [
    ...rows.map((r) => ({ id: r.driver_id, url: r.driver?.avatar_url ?? null })),
    ...seats.map((s) => ({ id: s.user_id, url: s.profiles?.avatar_url ?? null })),
  ].slice(0, FACES)

  return (
    <section className={`pt-12 ${GUTTER}`}>
      <h2 className="eyebrow text-fg-muted">{t('rides.blockTitle')}</h2>

      {/* Mai no s'amaga mentre carrega. Un bloc que apareix tard és un bloc que algú
          ja ha lliscat per sobre. */}
      {rides.isError ? (
        <p className="mt-6 text-base text-fg-secondary [text-wrap:pretty]">
          {t('rides.failedSub')}
        </p>
      ) : rows.length === 0 ? (
        <p className="mt-6 text-base text-fg-secondary [text-wrap:pretty]">
          {rides.isPending ? t('rides.loading') : t('rides.emptyLede')}
        </p>
      ) : (
        <>
          <div className="mt-6 flex items-center gap-5">
            <span className="flex flex-none items-center">
              {faces.map((f, index) => (
                <span
                  key={`${f.id}-${String(index)}`}
                  className={index === 0 ? '' : '-ml-5'}
                  style={{ zIndex: FACES - index }}
                >
                  <Avatar src={f.url} size={34} />
                </span>
              ))}
            </span>
            <span className="min-w-0 flex-1 text-base font-bold [text-wrap:pretty]">
              {`${t('rides.cars', { count: rows.length })}, ${t('rides.riding', { count: riding })}`}
            </span>
          </div>
          <p className="mt-4 text-sm text-fg-muted [text-wrap:pretty]">
            {free === 0 ? t('rides.seatsNone') : t('rides.seatsLeft', { count: free })}
          </p>
        </>
      )}

      <NavRow
        to={`/esdeveniment/${eventId}/cotxes`}
        title={
          iAmIn ? t('rides.title') : rows.length === 0 ? t('rides.offerShort') : t('rides.goUp')
        }
        className="mt-5"
      />
    </section>
  )
}
