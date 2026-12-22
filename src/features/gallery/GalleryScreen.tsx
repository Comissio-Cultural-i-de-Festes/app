import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'

import { eventKeys, fetchEvent } from '@/features/event/api'
import { fetchSummaries, homeKeys } from '@/features/home/api'
import { dayStartIso, summaryOf } from '@/features/home/summary'
import { JuntaHeader } from '@/features/junta/JuntaHeader'
import { isJunta, useMyProfile } from '@/features/session/useMyProfile'
import { useUserId } from '@/features/session/useUserId'
import { errorKey } from '@/lib/errors'
import { Nota } from '@/ui/Nota/Nota'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'
import { EVENT_PHOTOS } from '@/lib/storage'
import { useSignedUrls } from '@/lib/useSignedUrls'

import { fetchPhotos, galleryKeys, uploadPhoto } from './api'
import { Viewer } from './Viewer'
import { Button } from '@/ui/Button/Button'

/**
 * La graella d'una nit.
 *
 * AQUÍ TOT SÓN MINIATURES. La bona, amb tot el detall, només es baixa quan
 * s'obre una. És la meitat del disseny que fa que recórrer dues-centes fotos
 * siguin cinc megues i no trenta-sis, i és la raó per la qual això va a
 * Supabase sense cap servidor pel mig.
 *
 * PUGEN ELS QUE HI VAN FITXAR. No els que van dir que hi anirien: els que hi
 * eren. El botó no surt a ningú més, i la base ho torna a dir per si el botó
 * s'equivoca.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

/** `noFoto` no es torna a provar: el fitxer no s'obrirà mai. */
type UploadState = 'esperant' | 'pujant' | 'feta' | 'fallada' | 'noFoto'
interface Pending {
  readonly file: File
  readonly state: UploadState
}

export function GalleryScreen() {
  const { t } = useTranslation()
  const { id = '' } = useParams()
  const userId = useUserId()
  const client = useQueryClient()
  const { data: profile } = useMyProfile()
  const picker = useRef<HTMLInputElement>(null)

  const [open, setOpen] = useState<number | null>(null)
  const [queue, setQueue] = useState<readonly Pending[]>([])
  const [busy, setBusy] = useState(false)

  // Només per a la fletxa d'enrere. El disseny hi posa el nom de l'activitat, i
  // «enrere» a seques no diu on tornes quan has arribat des de tres llocs.
  const event = useQuery({
    queryKey: eventKeys.one(id),
    queryFn: () => fetchEvent(id),
    enabled: id !== '',
  })

  const photos = useQuery({
    queryKey: galleryKeys.photos(id),
    queryFn: () => fetchPhotos(id),
    enabled: id !== '',
  })

  const thumbs = (photos.data ?? []).map((p) => p.thumb_path)
  const urls = useSignedUrls(EVENT_PHOTOS, thumbs)

  const desde = dayStartIso(new Date())
  const mine = useQuery({
    queryKey: homeKeys.summaries([id], desde),
    queryFn: () => fetchSummaries([id], desde),
    enabled: id !== '',
  })
  const wasThere = summaryOf(mine.data ?? [], id).mine === 'asistio'

  /**
   * D'una en una i no totes alhora.
   *
   * Quinze peticions en paral·lel sobre el wifi d'una sala amb dues-centes
   * persones és la manera de fer que no n'arribi cap. Les que fallin es queden
   * a la llista amb el seu «torna-hi» en comptes de desaparèixer.
   */
  // Cada fitxer va amb el lloc que té a la cua: en reintentar-ne uns quants,
  // s'ha de marcar la seva fila.
  async function run(files: readonly (readonly [number, File])[]): Promise<void> {
    setBusy(true)
    const mark = (i: number, state: UploadState) => {
      setQueue((q) => q.map((p, j) => (j === i ? { ...p, state } : p)))
    }
    for (const [i, file] of files) {
      mark(i, 'pujant')
      try {
        await uploadPhoto(file, id, userId)
        mark(i, 'feta')
      } catch (cause) {
        mark(i, errorKey(cause) === 'errors.notAnImage' ? 'noFoto' : 'fallada')
      }
    }
    setBusy(false)
    await client.invalidateQueries({ queryKey: galleryKeys.all() })
  }

  const done = queue.filter((p) => p.state === 'feta').length
  const failed = queue.flatMap((p, i) => (p.state === 'fallada' ? [[i, p.file] as const] : []))

  return (
    <main className="with-tabbar min-h-dvh bg-app">
      <JuntaHeader
        viaHistory
        to={`/esdeveniment/${id}`}
        label={event.data?.titulo ?? t('gallery.backToEvent')}
        title={t('gallery.title')}
      />

      <div className={`pt-6 ${GUTTER}`}>
        <p className="tabular text-md font-semibold text-fg-muted">
          {photos.data === undefined
            ? '\u00a0'
            : t('gallery.countShort', {
                n: photos.data.length,
                people: t('gallery.people', {
                  count: new Set(photos.data.map((p) => p.user_id)).size,
                }),
              })}
        </p>

        {wasThere ? (
          <>
            <input
              ref={picker}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                const files = [...(e.target.files ?? [])]
                e.target.value = ''
                if (files.length === 0) return
                setQueue(files.map((file) => ({ file, state: 'esperant' as const })))
                void run([...files.entries()])
              }}
            />
            <Button
              className="mt-6"
              disabled={busy}
              onClick={() => {
                picker.current?.click()
              }}
            >
              {t('gallery.upload')}
            </Button>
            <p className="mt-4 text-sm-lo text-fg-muted-lo [text-wrap:pretty]">
              {t('gallery.whoCanUpload')}
            </p>
          </>
        ) : null}

        {queue.length === 0 ? null : (
          <Progress queue={queue} done={done} busy={busy} onRetry={() => void run(failed)} />
        )}
      </div>

      {photos.isPending ? (
        // La graella, amb la mateixa rajola buida que ja fa servir cada foto
        // que encara no ha arribat.
        <Skeleton className="mt-7 grid grid-cols-3 gap-[2px]">
          {Array.from({ length: 9 }, (_, i) => (
            <SkeletonBar key={i} w="w-full" h="h-auto" className="aspect-square" />
          ))}
        </Skeleton>
      ) : photos.isError ? (
        <p role="alert" className={`py-8 text-md font-bold text-error ${GUTTER}`}>
          {t(errorKey(photos.error))}
        </p>
      ) : (photos.data?.length ?? 0) === 0 ? (
        <Empty wasThere={wasThere} />
      ) : (
        <>
          <div className="mt-7 grid grid-cols-3 gap-[2px]">
            {(photos.data ?? []).map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setOpen(i)
                }}
                aria-label={t('gallery.thumbLabel', { n: i + 1, total: photos.data?.length ?? 0 })}
                className="aspect-square bg-surface-3"
              >
                {urls.data?.get(p.thumb_path) === undefined ? null : (
                  <img
                    src={urls.data.get(p.thumb_path)}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="size-full object-cover"
                  />
                )}
              </button>
            ))}
          </div>
          <p className={`mt-6 pb-10 text-sm-lo text-fg-muted-lo [text-wrap:pretty] ${GUTTER}`}>
            {t('gallery.thumbsNote')}
          </p>
        </>
      )}

      {open === null || photos.data === undefined ? null : (
        <Viewer
          photos={photos.data}
          index={open}
          isAdmin={isJunta(profile)}
          onClose={() => {
            setOpen(null)
          }}
        />
      )}
    </main>
  )
}

/**
 * Pujant.
 *
 * La barra és de fitxers acabats i no de bytes: `upload` de Supabase no diu
 * quant en porta, i dibuixar una barra que avanci sola seria inventar-se una
 * xifra. Amb quinze fotos, quinze passos ja és prou moviment per saber que no
 * s'ha penjat.
 */
function Progress({
  queue,
  done,
  busy,
  onRetry,
}: {
  readonly queue: readonly Pending[]
  readonly done: number
  readonly busy: boolean
  readonly onRetry: () => void
}) {
  const { t } = useTranslation()
  const failed = queue.some((p) => p.state === 'fallada')

  return (
    <section className="mt-7 border border-surface-5 bg-surface-1 px-9 py-8">
      <div className="flex items-baseline justify-between gap-5">
        <h2 className="display text-d-s">{t('gallery.uploading')}</h2>
        <span className="tabular text-sm-lo font-bold text-fg-muted-lo">
          {t('gallery.uploadCount', { n: done, total: queue.length })}
        </span>
      </div>

      <div className="mt-4 h-[6px] bg-surface-3">
        <div
          className="h-[6px] bg-success transition-[width]"
          style={{ width: `${String(Math.round((done / queue.length) * 100))}%` }}
        />
      </div>

      <ul className="mt-7 grid gap-5">
        {queue.map((p, i) => (
          <li key={`${p.file.name}${String(i)}`} className="flex items-center gap-6">
            <span className="size-[44px] flex-none bg-surface-4" />
            <span className="min-w-0 flex-1 truncate text-sm text-fg-secondary">
              {p.file.name} · {t(`gallery.state.${p.state}`)}
            </span>
            {p.state === 'feta' ? (
              <span aria-hidden="true" className="flex-none text-md font-extrabold text-success">
                ✓
              </span>
            ) : null}
          </li>
        ))}
      </ul>

      {queue.some((p) => p.state === 'noFoto') ? (
        <p role="alert" className="mt-5 text-md font-bold text-error [text-wrap:pretty]">
          {t('errors.notAnImage')}
        </p>
      ) : null}

      {failed && !busy ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-6 min-h-[44px] text-md font-bold text-fg underline underline-offset-2"
        >
          {t('actions.retry')}
        </button>
      ) : null}

      <p className="mt-6 text-sm-lo text-fg-muted-lo [text-wrap:pretty]">
        {t('gallery.uploadNote')}
      </p>
    </section>
  )
}

/** Dues frases diferents, perquè són dues situacions diferents. */
function Empty({ wasThere }: { readonly wasThere: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="px-[var(--ds-gutter)] pt-9 pb-10">
      <Nota titol={t('gallery.empty.title')}>
        {wasThere ? t('gallery.empty.yours') : t('gallery.empty.theirs')}
      </Nota>
    </div>
  )
}
