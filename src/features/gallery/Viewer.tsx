import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { formatDateTime } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { errorKey } from '@/lib/errors'
import { EVENT_PHOTOS } from '@/lib/storage'
import { useSignedUrls } from '@/lib/useSignedUrls'
import { Confirm } from '@/ui/Confirm/Confirm'
import { useModalFocus } from '@/ui/Modal/useModalFocus'
import { useNit } from '@/ui/nit'

import { deletePhoto, type GalleryPhoto, galleryKeys } from './api'
import { ReportSheet } from './ReportSheet'

/**
 * Una foto, a tota pantalla.
 *
 * És l'únic lloc de la galeria on es baixa la foto de debò: la graella són
 * miniatures i prou, i aquesta és la meitat del disseny que fa que dues-centes
 * fotos siguin cinc megues i no trenta-sis. Per això la foto gran també se
 * signa aquí, quan s'obre, i no amb la graella: signar-les totes per endavant
 * no baixava res, però era una firma per foto que ningú no havia de mirar.
 *
 * «Esborra-la» només surt a qui la va pujar i a la junta, i la base ho torna a
 * dir: la política d'esborrat no es fia d'aquest botó.
 */

/** El dit no va recte: menys que això és un scroll, no un gest. */
const SWIPE_PX = 40

// El vidre fosc és el mateix que la fletxa de tornar de l'esdeveniment: una
// glifa sola sobre una foto clara no es veu.
const ARROW =
  'absolute top-1/2 grid size-[44px] -translate-y-1/2 place-items-center rounded-full ' +
  'bg-[var(--ds-bg-over-photo)] text-2xl text-fg backdrop-blur-[6px] ' +
  'aria-disabled:text-fg-faint-lo aria-disabled:backdrop-blur-none'

export function Viewer({
  photos,
  index,
  isAdmin,
  onClose,
}: {
  readonly photos: readonly GalleryPhoto[]
  readonly index: number
  readonly isAdmin: boolean
  readonly onClose: () => void
}) {
  useNit()
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const client = useQueryClient()
  const [at, setAt] = useState(index)
  const [reporting, setReporting] = useState(false)
  // L'id de la foto que s'està a punt d'esborrar: en passar a una altra, la pregunta se'n va.
  const [confirming, setConfirming] = useState<string | null>(null)
  const confirmBox = useRef<HTMLDivElement>(null)
  const deleteButton = useRef<HTMLButtonElement>(null)
  const asked = useRef(false)

  const photo = photos[at] ?? null
  // La del costat també: signar-la quan ja s'ha lliscat vol dir «Carregant» a
  // cada foto, i a la mateixa petició no costa res més. Només es signa, no es
  // baixa: la imatge no es demana fins que es mira.
  const full = useSignedUrls(EVENT_PHOTOS, [
    photo?.path ?? null,
    photos[at - 1]?.path ?? null,
    photos[at + 1]?.path ?? null,
  ])

  const remove = useMutation({
    mutationFn: () => (photo === null ? Promise.resolve() : deletePhoto(photo)),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: galleryKeys.all() })
      onClose()
    },
  })

  // Escape, la trampa del tabulador, el scroll bloquejat i el retorn del focus:
  // el mateix que el Sheet, que fins ara era l'únic que ho tenia.
  const panel = useRef<HTMLDivElement>(null)
  useModalFocus(panel, onClose)

  // La pila de `useModalFocus` governa Escape i el tabulador, però les fletxes
  // se les posa qui les vulgui —i per tant no hi passen. Amb el full de
  // denúncia obert, ArrowRight canviava la foto de sota mentre el full seguia
  // apuntant a la que hi havia: es denunciava una i se'n mirava una altra.
  useEffect(() => {
    if (reporting) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setAt((i) => Math.min(photos.length - 1, i + 1))
      if (e.key === 'ArrowLeft') setAt((i) => Math.max(0, i - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
    }
  }, [photos.length, reporting])

  // El focus va a «Cancel·la» en preguntar, i torna al botó en desdir-se.
  const sure = confirming !== null && confirming === photo?.id
  useEffect(() => {
    if (sure) confirmBox.current?.querySelector<HTMLElement>('button:last-of-type')?.focus()
    else if (asked.current) deleteButton.current?.focus()
    asked.current = sure
  }, [sure])

  // El comptador «3 de 42» promet una navegació que amb fletxes de teclat no
  // existeix en un mòbil, que és el 100% del públic: mirar les quaranta fotos
  // de la nit eren vuitanta tocs, tancant i reobrint des de la graella.
  //
  // Dues maneres, perquè cap de les dues es descobreix sola: els botons es
  // veuen i el dit ja ho prova.
  const go = (delta: number) => {
    setConfirming(null)
    setAt((i) => Math.min(photos.length - 1, Math.max(0, i + delta)))
  }

  // Només l'horitzontal. Sense comparar-lo amb el vertical, un scroll amb el
  // dit una mica tort canviaria de foto.
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const onTouchEnd = (e: React.TouchEvent) => {
    const from = swipe.current
    const to = e.changedTouches[0]
    swipe.current = null
    // El full tapa la imatge, però no tota l'alçada del contenidor que escolta.
    if (reporting || from === undefined || from === null || to === undefined) return
    const dx = to.clientX - from.x
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(to.clientY - from.y)) return
    go(dx < 0 ? 1 : -1)
  }

  if (photo === null) return null
  const url = full.data.get(photo.path) ?? null

  return (
    <div
      ref={panel}
      // Perquè el focus tingui on caure si el diàleg encara no té cap botó.
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={t('gallery.viewer.label')}
      className="fixed inset-0 z-50 mx-auto flex max-w-[var(--ds-shell-max-w)] flex-col bg-root outline-none"
    >
      <div className="flex items-center justify-between px-7 py-5">
        <button
          type="button"
          onClick={onClose}
          aria-label={t('actions.close')}
          className="grid size-[44px] place-items-center text-xl text-fg-secondary"
        >
          ✕
        </button>
        <span aria-live="polite" className="tabular text-sm font-bold text-fg-muted">
          {t('gallery.viewer.position', { n: at + 1, total: photos.length })}
        </span>
        <span className="size-[44px]" />
      </div>

      <div
        onTouchStart={(e) => {
          const t0 = e.touches[0]
          swipe.current = reporting || t0 === undefined ? null : { x: t0.clientX, y: t0.clientY }
        }}
        onTouchEnd={onTouchEnd}
        className="relative flex min-h-0 flex-1 items-center justify-center"
      >
        {url === null ? (
          <p className="text-fg-muted">{t('state.loading')}</p>
        ) : (
          <img
            src={url}
            alt={t('gallery.viewer.alt', { name: photo.nom })}
            referrerPolicy="no-referrer"
            className="max-h-full max-w-full object-contain"
          />
        )}

        <button
          type="button"
          aria-disabled={at === 0}
          onClick={() => {
            go(-1)
          }}
          aria-label={t('gallery.viewer.prev')}
          className={ARROW + ' left-3'}
        >
          <span aria-hidden="true">‹</span>
        </button>
        <button
          type="button"
          aria-disabled={at === photos.length - 1}
          onClick={() => {
            go(1)
          }}
          aria-label={t('gallery.viewer.next')}
          className={ARROW + ' right-3'}
        >
          <span aria-hidden="true">›</span>
        </button>
      </div>

      <div className="px-10 pt-7 pb-[calc(var(--ds-safe-bottom)+22px)]">
        <p className="text-md-lo font-semibold text-fg-secondary [text-wrap:pretty]">
          {t('gallery.viewer.by', {
            name: photo.nom,
            when: formatDateTime(new Date(photo.created_at), locale),
          })}
        </p>

        <div className="mt-6 flex gap-10">
          <button
            type="button"
            disabled={photo.denunciada}
            onClick={() => {
              setReporting(true)
            }}
            className="min-h-[44px] text-md font-bold text-fg underline underline-offset-2 disabled:text-fg-muted-lo"
          >
            {photo.denunciada ? t('gallery.report.already') : t('gallery.report.action')}
          </button>

          {(photo.meva || isAdmin) && !sure ? (
            <button
              ref={deleteButton}
              type="button"
              onClick={() => {
                setConfirming(photo.id)
              }}
              className="min-h-[44px] text-md font-bold text-fg underline underline-offset-2"
            >
              {t('gallery.delete')}
            </button>
          ) : null}
        </div>

        {sure ? (
          <div ref={confirmBox}>
            <Confirm
              className="mt-5"
              cta={t('gallery.delete')}
              cancel={t('actions.cancel')}
              busy={remove.isPending}
              onConfirm={() => {
                remove.mutate()
              }}
              onCancel={() => {
                setConfirming(null)
              }}
            >
              <p className="text-md font-semibold [text-wrap:pretty]">{t('gallery.deleteSure')}</p>
            </Confirm>
          </div>
        ) : null}

        {remove.isError ? (
          <p role="alert" className="mt-4 text-md font-bold text-error [text-wrap:pretty]">
            {t(errorKey(remove.error))}
          </p>
        ) : null}
      </div>

      {reporting ? (
        <ReportSheet
          photoId={photo.id}
          onClose={() => {
            setReporting(false)
            void client.invalidateQueries({ queryKey: galleryKeys.all() })
          }}
        />
      ) : null}
    </div>
  )
}
