import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { errorKey } from '@/lib/errors'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'
import { EVENT_PHOTOS } from '@/lib/storage'
import { useSignedUrls } from '@/lib/useSignedUrls'

import { fetchPhotoCount, fetchPhotos, galleryKeys } from './api'
import { NavRow } from '@/ui/Row/Row'

/** Tres miniatures i el recompte. Amb zero fotos també surt. */

const PEEK = 3

export function GalleryBlock({ eventId }: { readonly eventId: string }) {
  const { t } = useTranslation()

  const count = useQuery({
    queryKey: galleryKeys.count(eventId),
    queryFn: () => fetchPhotoCount(eventId),
  })

  // Només les tres primeres files, i només les seves miniatures. La graella
  // sencera la demana la pantalla de la galeria.
  const photos = useQuery({
    queryKey: galleryKeys.photos(eventId),
    queryFn: () => fetchPhotos(eventId),
  })

  const first = (photos.data ?? []).slice(0, PEEK)
  const thumbs = first.map((p) => p.thumb_path)
  const urls = useSignedUrls(EVENT_PHOTOS, thumbs)

  const total = count.data?.quantes ?? 0
  const rest = Math.max(0, total - PEEK)
  // Un error de xarxa no és «encara no hi ha cap foto».
  const failed = count.isError || photos.isError

  return (
    <section className="pt-12 px-[var(--ds-gutter)]">
      <div className="flex items-baseline justify-between gap-5">
        <h2 className="eyebrow text-fg">{t('gallery.title')}</h2>
        {total === 0 ? null : (
          <span className="tabular text-sm-lo font-bold text-fg-muted-lo">
            {t('gallery.count', {
              n: total,
              people: t('gallery.people', { count: count.data?.persones ?? 0 }),
            })}
          </span>
        )}
      </div>

      {failed ? (
        <p role="alert" className="mt-5 text-sm font-semibold text-error [text-wrap:pretty]">
          {t(errorKey(count.error ?? photos.error))}
        </p>
      ) : count.isPending ? (
        <Skeleton className="mt-5">
          <div className="grid grid-cols-3 gap-[2px]">
            <SkeletonBar w="w-full" h="h-full" className="aspect-square" />
            <SkeletonBar w="w-full" h="h-full" className="aspect-square" />
            <SkeletonBar w="w-full" h="h-full" className="aspect-square" />
          </div>
        </Skeleton>
      ) : total === 0 ? (
        <p className="mt-5 text-sm text-fg-muted [text-wrap:pretty]">{t('gallery.blockEmpty')}</p>
      ) : (
        <div className="mt-5 grid grid-cols-3 gap-[2px]">
          {first.map((p, i) => (
            <div key={p.id} className="relative aspect-square bg-surface-4">
              {urls.data?.get(p.thumb_path) === undefined ? null : (
                <img
                  src={urls.data.get(p.thumb_path)}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="size-full object-cover"
                />
              )}
              {i === PEEK - 1 && rest > 0 ? (
                <span className="absolute inset-0 grid place-items-center bg-[var(--ds-bg-over-photo)] display text-d-md text-on-brand">
                  +{rest}
                </span>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <NavRow
        to={`/esdeveniment/${eventId}/fotos`}
        title={total === 0 ? t('gallery.openEmpty') : t('gallery.openAll')}
        className="mt-3"
      />
    </section>
  )
}
