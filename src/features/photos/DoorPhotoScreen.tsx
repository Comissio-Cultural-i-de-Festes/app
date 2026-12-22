import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useParams, useSearchParams } from 'react-router'

import { brand } from '@/config/brand'
import { useUserId } from '@/features/session/useUserId'
import { formatTime } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { errorKey } from '@/lib/errors'
import { captureFrame } from '@/lib/frame'
import { DOOR_PHOTOS } from '@/lib/storage'
import { useSignedUrls } from '@/lib/useSignedUrls'
import { useBack } from '@/lib/useBack'
import { useNit } from '@/ui/nit'

import { fetchNights, photoKeys, saveEntryPhoto, saveExitPhoto } from './api'
import { useSelfie } from './useSelfie'

/**
 * Les dues fotos de la nit, amb la mateixa càmera.
 *
 * Quina, ho diu `?half=`. Des de la migració 36 totes dues te les fas tu: la
 * d'arribada la disparava l'escàner tot sol i ja no, o sigui que l'única
 * diferència entre les dues és el text i on va a parar el fitxer.
 *
 * La càmera es demana aquí i no en obrir l'app: un objectiu que s'encén sol a
 * les onze del matí és una emboscada. Sempre a un toc d'un botó que diu per
 * què.
 *
 * A la de sortida, la d'arribada surt a la cantonada mentre te la fas, que és
 * tota la gràcia del díptic. Només la teva: la política d'storage refusaria la
 * de qualsevol altre.
 */

const NO_FRAME = 'no_frame'

export function DoorPhotoScreen() {
  useNit()
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.language)
  const { eventId } = useParams()
  const [params] = useSearchParams()
  const id = eventId ?? ''
  // Sortida per defecte: és la que porta enllaçada tot el que hi havia abans
  // d'existir la d'arribada.
  const half = params.get('half') === 'entrada' ? 'entrada' : 'sortida'
  const meId = useUserId()
  const { back } = useBack(`/esdeveniment/${id}`)
  const exit = useBack(`/perfil/nits/${id}`)
  const cameFromDiptych = (useLocation().state as { from?: unknown } | null)?.from === 'diptych'
  const queryClient = useQueryClient()

  const videoRef = useRef<HTMLVideoElement>(null)
  const [facing, setFacing] = useState<'user' | 'environment'>('user')
  // Un obturador sobre un rectangle negre és un botó que no pot funcionar. El
  // vídeo ens diu quan té mida, i fins llavors no hi ha res per capturar: és
  // l'estat entre que es tanca el diàleg de permisos i arriba el primer
  // fotograma, i en un mòbil lent és un segon visible.
  const [ready, setReady] = useState(false)
  const cameraError = useSelfie(videoRef, facing)

  const nights = useQuery({ queryKey: photoKeys.nights(), queryFn: fetchNights })
  const night = nights.data?.find((n) => n.event_id === id)

  const entry = night?.entry_photo_url ?? null
  const thumb = useSignedUrls(DOOR_PHOTOS, entry === null ? [] : [entry])

  const save = useMutation({
    mutationFn: async () => {
      const photo = await captureFrame(videoRef.current)
      // La càmera s'ha obert però encara no ha entregat cap fotograma, cosa que passa
      // en el primer instant després que es tanqui el diàleg de permisos. Té el
      // seu propi missatge: passar-lo per errorKey culparia la xarxa d'una lent
      // que encara s'està despertant.
      if (photo === null) throw new Error(NO_FRAME)
      if (half === 'entrada') await saveEntryPhoto(id, meId, photo)
      else await saveExitPhoto(id, meId, photo)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: photoKeys.nights() })
      if (half === 'entrada') {
        back()
      } else if (cameFromDiptych) {
        // El díptic és el pare d'aquesta pantalla només si s'hi ha arribat
        // des d'allà; des de la fitxa o l'inici, enrere no és el díptic.
        exit.back()
      } else {
        exit.replace()
      }
    },
  })

  return (
    <main className="relative flex min-h-dvh flex-col bg-[var(--ds-bg-door)] text-fg">
      <video
        ref={videoRef}
        playsInline
        muted
        aria-hidden="true"
        onLoadedMetadata={() => {
          setReady(true)
        }}
        // Reflectit només a la càmera frontal. Un selfie que no és reflectit sembla
        // una altra persona, i una foto de la posterior reflectida sembla un
        // error.
        className={`absolute inset-0 size-full object-cover ${facing === 'user' ? 'scale-x-[-1]' : ''}`}
      />
      <div aria-hidden="true" className="door-scrim absolute inset-0" />

      <header className="relative z-10 pt-[max(calc(var(--ds-safe-top)+8px),12px)]">
        <div className="flex items-center justify-between gap-5 px-8">
          <button
            type="button"
            onClick={back}
            aria-label={t('actions.close')}
            className="grid size-[44px] place-items-center text-xl font-bold text-fg"
          >
            <span aria-hidden="true">✕</span>
          </button>
          <p className="eyebrow text-fg-secondary">{t(`doorPhoto.${half}.eyebrow`)}</p>
          <button
            type="button"
            onClick={() => {
              setReady(false)
              setFacing((f) => (f === 'user' ? 'environment' : 'user'))
            }}
            aria-label={t('exitPhoto.flip')}
            className="grid size-[44px] place-items-center text-lg text-fg"
          >
            <span aria-hidden="true">⟳</span>
          </button>
        </div>
      </header>

      {/* Com vas entrar, mentre decideixes com en vas sortir. */}
      {half === 'entrada' || entry === null ? null : (
        <div className="absolute top-[118px] right-8 z-10 w-[88px]">
          <img
            src={thumb.data?.get(entry) ?? ''}
            alt={t('exitPhoto.entryAlt')}
            className="h-[118px] w-full border-2 border-fg bg-surface-3 object-cover"
          />
          <p className="mt-3 text-right text-sm font-semibold">
            {t('exitPhoto.thatsHowYouCameIn')}
          </p>
          {night?.checked_in_at == null ? null : (
            <p className="text-right text-sm font-semibold text-fg-muted">
              {formatTime(new Date(night.checked_in_at), locale)}
            </p>
          )}
        </div>
      )}

      <div className="relative z-10 flex-1" />

      {cameraError === null ? (
        <div className="relative z-10 bg-[var(--ds-bg-over-photo)] px-8 pt-8">
          <h1 className="display text-d-sm [text-wrap:balance]">{t(`doorPhoto.${half}.title`)}</h1>
          <p className="mt-5 text-sm text-fg-secondary [text-wrap:pretty]">
            {t(`doorPhoto.${half}.note`)}
          </p>
        </div>
      ) : (
        <div className="relative z-10 bg-[var(--ds-bg-over-photo)] px-8 pt-8">
          <p role="alert" className="text-lg font-bold text-[var(--ds-warning)] [text-wrap:pretty]">
            {/* Les d'aquesta pantalla i no les de l'escàner: aquelles diuen
                «fes l'alta pel nom», que és una acció de la junta i no de qui
                s'està fent la foto. */}
            {t(`doorPhoto.camera.${cameraError}`, { app: brand.shortName })}
          </p>
        </div>
      )}

      {save.isError ? (
        <p
          role="alert"
          className="relative z-10 bg-[var(--ds-bg-over-photo)] px-8 pt-5 text-md font-bold text-error [text-wrap:pretty]"
        >
          {t(
            save.error instanceof Error && save.error.message === NO_FRAME
              ? 'exitPhoto.noFrame'
              : errorKey(save.error),
          )}
        </p>
      ) : null}

      <footer className="relative z-10 bg-[var(--ds-bg-over-photo)] px-8 py-9 pb-[calc(var(--ds-safe-bottom)+22px)]">
        <div className="flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={back}
            className="min-h-[44px] min-w-[64px] text-left text-base font-bold text-fg-secondary"
          >
            {t('exitPhoto.notNow')}
          </button>
          <button
            type="button"
            disabled={cameraError !== null || !ready || save.isPending}
            onClick={() => {
              save.mutate()
            }}
            aria-label={t('exitPhoto.shutter')}
            className="size-[78px] flex-none rounded-full border-4 border-fg bg-brand-cta shadow-[0_0_0_6px_var(--ds-bg-door)] disabled:opacity-40"
          />
          <span className="min-w-[64px] text-right text-sm-lo font-semibold text-fg-muted [text-wrap:pretty]">
            {save.isPending
              ? t('exitPhoto.saving')
              : ready
                ? t('exitPhoto.canRetake')
                : t('exitPhoto.waking')}
          </span>
        </div>
      </footer>
    </main>
  )
}
